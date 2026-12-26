"use client";

import {LocalFilePicker} from "./local-file-picker";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { MAX_CLOUD_FILE_BYTES, MAX_CLOUD_PHOTO_BYTES, type ArchiveKind, type CloudAsset, type CloudEntitlement, type CloudOrg, type CloudProject, type CloudRevision, type CloudWriteReceipt } from "../lib/cloud/protocol";
import { clearPendingWrite, pendingWriteScope, readPendingWrite, reservePendingWrite, writeDigest, PendingWriteError, type PendingWrite, type PendingWriteAction } from "../lib/cloud/pending-write";
import { reviewedRevision, revisionReviewKey } from "../lib/cloud/revision-review";
import { CloudAuditHistory } from "./cloud-audit-history";
import { isLocalPrivacyModeEnabled } from "../lib/packing/version-meta";
import {prepareBarcodeEncoder} from "../lib/packing/code-generator";
import { parseWorkspaceBackup } from "../lib/packing/workspace-file";
import { cargoRequest, CloudClientError, cloudMessage, type CloudNotice, downloadCloud } from "./cloud-client";
import { CloudMembership, CloudSharing } from "./cloud-membership";
import { tr, useLanguage } from "./language";
import { cloudFormats } from "../lib/cloud/cloud-formats";

type Props = { org: CloudOrg; actorEmail: string; backup: string; disabled: boolean; sandbox: boolean; onRestore: (payload: string) => void; onJoin: (orgId: string) => Promise<void>; onExpired: () => void };
export type CloudCommand = <T>(action: string, body?: object) => Promise<T>;
export type CloudAction = (fn: () => Promise<void>, success?: CloudNotice) => Promise<void>;
const roleLabels = { owner: ["所有者", "Owner"], editor: ["编辑", "Editor"], viewer: ["只读", "Viewer"] } as const;
const kinds: Record<ArchiveKind, [string, string]> = {
  field: ["现场事件 JSON", "Field events JSON"], weighing: ["核重 JSON", "Weighing JSON"],
  operations: ["作业记录 JSON", "Operation records JSON"], "fleet-handoff": ["多柜交接 JSON", "Fleet handoff JSON"], photo: ["照片", "Photo"],
};
type Staged = { payload: string; rows: number; bytes: number; source?: string };
type Context = { project: CloudProject; revisions: CloudRevision[]; current: CloudRevision; page: number; assets: CloudAsset[] };

async function photoPayload(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return btoa(chunks.join(""));
}

export function CloudOrgWorkspace({ org, actorEmail, backup, disabled, sandbox, onRestore, onJoin, onExpired }: Props) {
  const { date: stamp, size: sizeText } = cloudFormats(useLanguage());
  const [projects, setProjects] = useState<CloudProject[]>([]);
  const [access, setAccess] = useState<CloudEntitlement>();
  const [context, setContext] = useState<Context>();
  const [stage, setStage] = useState<Staged>();
  const [approvedHead, setApprovedHead] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<CloudNotice>();
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<ArchiveKind>("field");
  const [assetFile, setAssetFile] = useState<File>();
  const [pending, setPending] = useState<PendingWrite | null>(null);
  const [receiptMissing, setReceiptMissing] = useState(false);
  const [journalReady, setJournalReady] = useState(false);
  const journalScope = useRef<string | null>(null);
  const alive = useRef<AbortController | null>(null);
  const running = useRef(false);
  const expired = useRef(onExpired);
  const archiveInput = useRef<HTMLInputElement>(null);
  const command: CloudCommand = useCallback(<T,>(action: string, body: object = {}) =>
    cargoRequest<T>("/data", { ...body, action, orgId: org.id }, alive.current?.signal), [org.id]);

  const refresh = useCallback(async () => {
    const [list, info] = await Promise.all([command<CloudProject[]>("projects"), command<CloudEntitlement>("entitlements")]);
    if (alive.current?.signal.aborted) return list;
    setProjects(list);
    setAccess(info);
    return list;
  }, [command]);

  useEffect(() => { expired.current = onExpired; }, [onExpired]);
  useEffect(() => {
    let cancelled = false;
    journalScope.current = null;
    void (async () => {
      try {
        const scope = await pendingWriteScope(org.id, actorEmail);
        const prior = readPendingWrite(sessionStorage, scope);
        if (cancelled) return;
        journalScope.current = scope;
        setPending(prior);
        setReceiptMissing(false);
        setJournalReady(true);
      } catch { if (!cancelled) setNotice(cloudMessage(new CloudClientError("pending-write-storage", 409))); }
    })();
    return () => { cancelled = true; };
  }, [org.id, actorEmail]);
  useEffect(() => {
    const controller = new AbortController();
    alive.current = controller;
    void refresh().catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof CloudClientError && error.status === 401) expired.current();
      else setNotice(cloudMessage(error));
    });
    return () => controller.abort();
  }, [refresh]);

  const run: CloudAction = async (fn, success) => {
    if (running.current || alive.current?.signal.aborted) return;
    running.current = true;
    setBusy(true);
    setNotice(undefined);
    try {
      await fn();
      if (!alive.current?.signal.aborted && success) setNotice(success);
    } catch (error) {
      if (alive.current?.signal.aborted) return;
      if (error instanceof CloudClientError && error.status === 401) expired.current();
      else {
        if (error instanceof CloudClientError && error.code === "revision-conflict") setApprovedHead(null);
        setNotice(cloudMessage(error instanceof PendingWriteError ? new CloudClientError(error.code, 409) : error));
      }
    } finally {
      running.current = false;
      if (!alive.current?.signal.aborted) setBusy(false);
    }
  };

  const canWrite = org.role !== "viewer" && !access?.paused;
  async function writeWithReceipt(action: PendingWriteAction, body: object) {
    if (isLocalPrivacyModeEnabled()) throw new CloudClientError("local-privacy", 403);
    const scope = journalScope.current;
    const signal = alive.current?.signal;
    if (!scope || !journalReady) throw new PendingWriteError("pending-write-storage");
    const digest = await writeDigest([action, body]);
    if (signal?.aborted) throw new Error("Aborted");
    const entry = reservePendingWrite(sessionStorage, scope, action, digest);
    setPending(entry);
    setReceiptMissing(false);
    const result = await command<{ projectId: string; resourceId: string }>(action, { ...body, key: entry.key });
    if (!result.projectId || !result.resourceId) throw new CloudClientError("unavailable", 503);
    clearPendingWrite(sessionStorage, scope, entry.key);
    if (!signal?.aborted) setPending(null);
    return result;
  }
  async function checkReceipt() {
    const scope = journalScope.current;
    if (!scope) throw new PendingWriteError("pending-write-storage");
    const entry = readPendingWrite(sessionStorage, scope);
    if (!entry) { setPending(null); return; }
    const receipt = await command<CloudWriteReceipt>("write-receipt", { key: entry.key });
    if (receipt.state === "not-found") {
      setReceiptMissing(true);
      setNotice(["暂未找到已提交回执。原请求可能仍在处理中；优先使用相同资料重试。", "No committed receipt found. The original request may still be processing; prefer retrying identical data."]);
      return;
    }
    if (receipt.state !== "committed" || !receipt.projectId || !receipt.resourceId) throw new CloudClientError("unavailable", 503);
    clearPendingWrite(sessionStorage, scope, entry.key);
    if (alive.current?.signal.aborted) return;
    setPending(null); setReceiptMissing(false);
    // Clear only a preview that exactly matches the acknowledged request.
    // A different staged local snapshot remains available to the user.
    if (stage && entry.action !== "save-asset") {
      const body = entry.action === "create-project" ? { name: name.trim(), payload: stage.payload } :
        context ? { projectId: context.project.id, expectedHead: context.project.head, payload: stage.payload } : null;
      if (body && await writeDigest([entry.action, body]) === entry.digest) setStage(undefined);
    }
    setApprovedHead(null);
    const list = await refresh();
    const item = list.find(row => row.id === receipt.projectId);
    if (item) await selectProject(item);
    setNotice(["已确认此前的云端写入成功。请核对已保存项目，避免再次上传。", "The previous cloud write is confirmed. Review the saved project before uploading again."]);
  }
  function abandonReceipt() {
    if (!pending || !receiptMissing || !journalScope.current) return;
    if (!window.confirm(tr("未找到回执并不代表原请求失败。放弃请求编号后重新提交可能产生重复记录，确定放弃？", "A missing receipt does not prove failure. Abandoning this ID and resubmitting may create duplicates. Continue?"))) return;
    clearPendingWrite(sessionStorage, journalScope.current, pending.key);
    setPending(null); setReceiptMissing(false); setApprovedHead(null);
  }
  async function preview(payload: string, source?: string) {
    const bytes = new TextEncoder().encode(payload).length;
    if (bytes > MAX_CLOUD_FILE_BYTES) throw new CloudClientError("file-too-large", 413);
    try {
      await prepareBarcodeEncoder();
      const inputs = parseWorkspaceBackup(payload);
      setStage({ payload, source, bytes, rows: inputs.products.length });
      setApprovedHead(null);
    } catch { throw new CloudClientError("invalid-workspace", 400); }
  }
  async function selectProject(item: CloudProject, revisionId?: string, page = 0) {
    const revisions = await command<CloudRevision[]>("history", { projectId: item.id, page });
    const current = revisions.find(row => row.id === (revisionId ?? item.head)) ?? revisions[0];
    if (!current) throw new CloudClientError("not-found", 404);
    const assets = await command<CloudAsset[]>("assets", { projectId: item.id, revisionId: current.id });
    if (alive.current?.signal.aborted) return;
    setContext({ project: item, revisions, current, page, assets });
    setApprovedHead(null);
    setAssetFile(undefined);
    if (archiveInput.current) archiveInput.current.value = "";
  }
  async function refreshSelected() {
    const list = await refresh();
    const selected = list.find(row => row.id === context?.project.id);
    if (selected) await selectProject(selected);
  }
  async function save(asNew: boolean) {
    if (!stage || !canWrite || !asNew && !reviewedRevision(context?.project, approvedHead)) return;
    const selected = context?.project;
    const body = asNew ? { name: name.trim() } : { projectId: selected!.id, expectedHead: selected!.head };
    const action = asNew ? "create-project" : "save-revision";
    const stored = await writeWithReceipt(action, { ...body, payload: stage.payload });
    // Acknowledged write is final even if the subsequent list refresh fails.
    if (alive.current?.signal.aborted) return;
    setStage(undefined);
    setApprovedHead(null);
    const list = await refresh();
    if (alive.current?.signal.aborted) return;
    const item = list.find(row => row.id === stored.projectId);
    if (item) await selectProject(item);
  }
  async function openRevision(download: boolean) {
    if (!context) return;
    const data = await command<CloudRevision & { payload: string }>("revision", { projectId: context.project.id, revisionId: context.current.id });
    if (alive.current?.signal.aborted) return;
    if (download) downloadCloud(`CargoFit-${data.id}.json`, new Blob([data.payload], { type: "application/json" }));
    else onRestore(data.payload);
  }
  async function uploadArchive() {
    if (!context || !assetFile) return;
    if (assetFile.size > (kind === "photo" ? MAX_CLOUD_PHOTO_BYTES : MAX_CLOUD_FILE_BYTES)) throw new CloudClientError("file-too-large", 413);
    const payload = kind === "photo" ? await photoPayload(assetFile) : await assetFile.text();
    if (alive.current?.signal.aborted) return;
    await writeWithReceipt("save-asset", { projectId: context.project.id, revisionId: context.current.id, kind, name: assetFile.name, mime: assetFile.type, payload });
    if (alive.current?.signal.aborted) return;
    setAssetFile(undefined);
    if (archiveInput.current) archiveInput.current.value = "";
    await refresh();
    await selectProject(context.project, context.current.id, context.page);
  }
  async function getAsset(asset: CloudAsset) {
    if (!context) return;
    const data = await command<CloudAsset & { payload: string }>("asset", {
      projectId: context.project.id, revisionId: context.current.id, assetId: asset.id,
    });
    if (alive.current?.signal.aborted) return;
    downloadCloud(data.name, new Blob([Uint8Array.from(atob(data.payload), c => c.charCodeAt(0))], { type: data.mime }));
  }

  return <>
    <div className="feature-toolbar">
      <strong>{tr(roleLabels[org.role][0], roleLabels[org.role][1])}</strong>
      <button className="button" disabled={busy || disabled} onClick={() => void run(refreshSelected)}>{tr("刷新云端资料", "Refresh cloud data")}</button>
    </div>
    <p role="status">{notice && tr(...notice)}</p>
    {pending && <fieldset className="cloud-section" disabled={busy || disabled}>
      <legend>{tr("待确认云端写入", "Unresolved cloud write")}</legend>
      <p className="feature-note">{tr("保留了请求编号，但未保存货物明细。可核对服务器回执，或选择完全相同的资料、操作和目标后重试。", "The request ID is retained without cargo contents. Check its receipt, or retry the exact same data, operation and target.")} · <span style={{ overflowWrap: "anywhere" }}>{pending.key}</span></p>
      <div className="feature-toolbar">
        <button className="button" onClick={() => void run(checkReceipt)}>{tr("核对保存回执", "Check write receipt")}</button>
        {receiptMissing && <button className="button ghost" onClick={() => void run(async () => abandonReceipt())}>{tr("放弃待确认编号", "Abandon unresolved ID")}</button>}
      </div>
    </fieldset>}
    <fieldset className="cloud-section" disabled={busy || disabled}>
      <legend>{tr("私有项目与版本", "Private projects and revisions")}</legend>
      <p>{tr("读取版本会先进入工作区恢复预览。保存前请核对预览和目标组织。", "Reading a version opens the workspace restore preview. Review the snapshot and destination before saving.")}</p>
      <label>{tr("云项目", "Cloud project")}<select value={context?.project.id ?? ""} onChange={event => {
        const item = projects.find(row => row.id === event.target.value);
        if (item) void run(() => selectProject(item)); else { setContext(undefined); setApprovedHead(null); }
      }}>
        <option value="">{tr("选择云项目", "Select a cloud project")}</option>
        {projects.map(row => <option key={row.id} value={row.id}>{row.name} · {row.versions}</option>)}
      </select></label>
      {context && <>
        <label>{tr("查看版本", "View revision")}<select value={context.current.id} onChange={event =>
          void run(() => selectProject(context.project, event.target.value, context.page))}>
          {context.revisions.map(row => <option key={row.id} value={row.id}>{stamp(row.createdAt)} · {row.sha256.slice(0, 10)}</option>)}
        </select></label>
        <div className="feature-toolbar">
          {context.page > 0 && <button className="button" onClick={() => void run(() => selectProject(context.project, undefined, context.page - 1))}>{tr("更新的版本", "Newer revisions")}</button>}
          {(context.page + 1) * 50 < context.project.versions && <button className="button" onClick={() => void run(() => selectProject(context.project, undefined, context.page + 1))}>{tr("更早的版本", "Older revisions")}</button>}
          <button className="button" onClick={() => void run(() => openRevision(false))}>{tr("预览恢复此版本", "Preview restore")}</button>
          <button className="button" onClick={() => void run(() => openRevision(true))}>{tr("下载此版本 JSON", "Download this revision")}</button>
        </div>
      </>}
      {canWrite && <>
        <div className="feature-toolbar">
          <button className="button" onClick={() => void run(async () => preview(backup))}>{tr("预览当前工作区", "Preview current workspace")}</button>
          <label>{tr("迁入本机备份", "Stage a local backup")}<LocalFilePicker type="file" accept=".json,application/json" onChange={event => {
            const file = event.target.files?.[0]; event.target.value = "";
            if (file) void run(async () => {
              if (file.size > MAX_CLOUD_FILE_BYTES) throw new CloudClientError("file-too-large", 413);
              await preview(await file.text(), file.name);
            });
          }}/></label>
        </div>
        {stage && <>
          <p className="feature-note">{stage.source ?? tr("当前工作区", "Current workspace")} · {stage.rows} {tr("货物行", "cargo rows")} · {sizeText(stage.bytes)}</p>
          <label>{tr("新项目名称", "New project name")}<input value={name} maxLength={120} onChange={event => setName(event.target.value)}/></label>
          {context && <div className="feature-note">
            <p>{tr("追加目标", "Append target")}: {context.project.name} · {tr("当前云端头版本", "Current cloud head")} {context.project.head.slice(0, 12)}</p>
            <label><input type="checkbox" checked={reviewedRevision(context.project, approvedHead)} onChange={event => setApprovedHead(event.target.checked ? revisionReviewKey(context.project) : null)}/>{tr("已核对当前云端版本，确认追加此预览。历史版本不会被覆盖。", "I reviewed the current cloud head and confirm appending this preview. History will not be overwritten.")}</label>
          </div>}
          <div className="feature-toolbar">
            <button className="button primary" disabled={!journalReady || !name.trim()} onClick={() => void run(() => save(true), ["已保存新项目。", "Project saved."])}>{tr("保存为新项目", "Save as a new project")}</button>
            {context && <button className="button" disabled={!journalReady || !reviewedRevision(context.project, approvedHead)} onClick={() => void run(() => save(false), ["已追加新版本。", "Revision appended."])}>{tr("追加到所选项目", "Append to the selected project")}</button>}
            <button className="button ghost" onClick={() => { setStage(undefined); setApprovedHead(null); }}>{tr("取消上传预览", "Discard upload preview")}</button>
          </div>
        </>}
      </>}
    </fieldset>
    {context && <fieldset className="cloud-section" disabled={busy || disabled}>
      <legend>{tr("此版本的私有附件", "Private files for this revision")}</legend>
      <ul>{context.assets.map(asset => <li key={asset.id}>
        <button className="button small" onClick={() => void run(() => getAsset(asset))}>{asset.name}</button> · {tr(...kinds[asset.kind])} · {sizeText(asset.bytes)}
      </li>)}</ul>
      {canWrite && <form className="feature-toolbar" onSubmit={(event: FormEvent) => {
        event.preventDefault(); void run(uploadArchive, ["已归档私有附件。", "Private file archived."]);
      }}>
        <label>{tr("附件类型", "Archive type")}<select value={kind} onChange={event => {
          setKind(event.target.value as ArchiveKind); setAssetFile(undefined); if (archiveInput.current) archiveInput.current.value = "";
        }}>{Object.entries(kinds).map(([id, title]) => <option key={id} value={id}>{tr(...title)}</option>)}</select></label>
        <label>{tr("选择私有附件", "Select a private file")}<LocalFilePicker ref={archiveInput} type="file" accept={kind === "photo" ? "image/png,image/jpeg,image/webp" : ".json,application/json"}
          onChange={event => { setAssetFile(event.target.files?.[0]); }} required/></label>
        <button className="button" type="submit" disabled={!journalReady || !assetFile}>{tr("确认上传附件", "Upload selected file")}</button>
      </form>}
    </fieldset>}
    {context && org.role === "owner" && <CloudSharing key={context.current.id} projectId={context.project.id} revisionId={context.current.id} command={command} run={run} disabled={busy || disabled}/>}
    {org.role === "owner" && <CloudAuditHistory command={command} run={run} disabled={busy || disabled} />}
    <CloudMembership actorEmail={actorEmail} org={org} access={access} sandbox={sandbox} command={command} run={run} disabled={busy || disabled} refresh={async () => { await refresh(); }} onJoin={onJoin}/>
  </>;
}
