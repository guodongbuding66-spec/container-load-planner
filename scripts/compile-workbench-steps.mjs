import ts from "typescript";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";

// These are pure, conditional page views. Keep the workflow hooks, refs,
// edits and callbacks in PackingApp across navigation, including a pending
// or failed download. Only the Pages browser build gets separate views.
// No secondary source copy or list of hundreds of props to keep in sync.
const groups = new Map([[3,"cargo"],[5,"rules"],[6,"rules"],[7,"results"]]);
// The extracted JSX must wait for its labels as well as its code. Use the
// scopes of the corresponding inner panels so both can share one request.
const dictionary = new Map([[3,"cargo"],[5,"planning"],[6,"planning"],[7,"review"],["tools","tools"]]);
// Only callbacks owned exclusively by a lazy view may move with that view.
// Keep the refs and all data/state in the controller across tab changes.
const localActions = new Map([
  [3,new Set([
    "quantityInput","addProduct","addCartonSet","addComponentToSet","alignSet","ungroupSet",
    "groupSelectedKit","removeProduct","loadDimensionTest","loadTwoCartonSetTest",
    "loadMultiCartonSetTest","loadRealA64M","loadSuppliedRealRecord","importCsv",
  ])],
  [5,new Set(["applyReversePlan"])],
  [7,new Set([
    "compareLayouts","togglePackingPlayback","movePackingProgress","exportCsv","exportReadableCsv",
    "toggleProductVisibility","selectOrthographicView","stopCalculation","locateReview",
    "downloadPackingListExcel","downloadPdf","reviewPalletRecipe","openLoadDiagnosis",
    "centerOfGravityReport",
  ])],
  ["tools",new Set(["adoptDeliveryVersion","adoptLoadedLocks","receiveFieldRecords"])],
]);
const file = "packing-app.tsx";

export function splitWorkbenchSteps(source) {
  // Bind just this file. No module resolution, reading user code from other
  // directories or printing JSX through a second transpiler.
  const options={noResolve:true,noLib:true,types:[],target:ts.ScriptTarget.Latest,jsx:ts.JsxEmit.Preserve};
  const tree=ts.createSourceFile(file,source,options.target,true);
  const host=ts.createCompilerHost(options);
  host.getSourceFile=name=>name===file ? tree : undefined;
  const program=ts.createProgram([file],options,host);
  const checker=program.getTypeChecker();
  const app=tree.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==="PackingApp");
  if (!app || program.getSyntacticDiagnostics(tree).length) throw Error("Invalid workbench source");

  const pages=new Map(),edits=[],wrappers=[];
  const imports=tree.statements.filter(node=>ts.isImportDeclaration(node)&&node.importClause);
  const inside=(node,scope)=>node.pos>=scope.pos && node.end<=scope.end;
  const reference=node=>ts.isShorthandPropertyAssignment(node.parent)&&node.parent.name===node
    ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);

  function extract(step,section) {
    if(step==="tools"){
      if(!ts.isJsxSelfClosingElement(section)||section.tagName.getText(tree)!=="WorkflowTools"||pages.has(step))
        throw Error("Review lazy workbench tools");
    } else if (!ts.isJsxElement(section) || section.openingElement.tagName.getText(tree)!=="section" ||
        !section.openingElement.attributes.properties.some(a=>ts.isJsxAttribute(a)&&a.name.text==="className"&&a.initializer?.text==="wizard-page") ||
        pages.has(step)) throw Error("Review lazy workbench step "+step);

    const captures=new Set(),neededImports=new Set();
    const actions=[],symbols=new Set(),stableCallbacks=new Set();
    const names=localActions.get(step);
    if(names)for(const statement of app.body.statements) {
      if(!ts.isVariableStatement(statement))continue;
      const list=statement.declarationList;
      for(const declaration of list.declarations){
        if(!ts.isIdentifier(declaration.name)||!names.has(declaration.name.text))continue;
        const fn=declaration.initializer;
        if(!fn || !(list.flags&ts.NodeFlags.Const) || list.declarations.length!==1)
          throw Error("Unexpected workbench action "+declaration.name.text);
        // Only the pure report and dependency-free callback may be declared
        // at the top of their generated component. Never move state or effects.
        if(ts.isCallExpression(fn)&&
          fn.arguments.length===2&&ts.isArrowFunction(fn.arguments[0])&&
          ts.isArrayLiteralExpression(fn.arguments[1])&&
          ((declaration.name.text==="centerOfGravityReport"&&fn.expression.getText(tree)==="useMemo"&&
            fn.arguments[1].getText(tree)==="[result]")||
           (fn.expression.getText(tree)==="useCallback"&&!fn.arguments[1].elements.length)))stableCallbacks.add(fn);
        else if(!ts.isArrowFunction(fn))throw Error("Review action lifetime "+declaration.name.text);
        actions.push(statement);
        symbols.add(reference(declaration.name));
      }
    }
    const local=node=>inside(node,section)||actions.some(action=>inside(node,action));
    function checkOtherUses(node){
      if(local(node))return;
      if(ts.isIdentifier(node)&&names.has(node.text)&&symbols.has(reference(node)))
        throw Error("Workbench action shared outside step "+step+": "+node.text);
      ts.forEachChild(node,checkOtherUses);
    }
    if(actions.length)checkOtherUses(app);
    function visit(node) {
      if (node.kind===ts.SyntaxKind.ThisKeyword || node.kind===ts.SyntaxKind.SuperKeyword ||
          ts.isIdentifier(node)&&node.text==="arguments" ||
          ts.isCallExpression(node)&&/^use[A-Z]/.test(node.expression.getText(tree))&&!stableCallbacks.has(node)) {
        throw Error("Keep component state outside workbench step "+step);
      }
      if (ts.isIdentifier(node)) {
        const symbol=reference(node);
        for (const declaration of symbol?.declarations??[]) {
          if (declaration.getSourceFile()!==tree || local(declaration)) continue;
          const statement=imports.find(value=>inside(declaration,value));
          if (statement) neededImports.add(statement);
          else if (symbol.flags & ts.SymbolFlags.Value) {
            if (ts.isVariableDeclaration(declaration)||ts.isBindingElement(declaration)) {
              let list=declaration.parent;
              while (!ts.isVariableDeclarationList(list)&&list.parent) list=list.parent;
              if (!(list.flags&ts.NodeFlags.Const)) throw Error("Mutable capture in step "+step+": "+node.text);
            }
            captures.add(node.text);
          }
        }
      }
      ts.forEachChild(node,visit);
    }
    for(const action of actions){
      visit(action);
      edits.push([action.getStart(tree),action.end,""]);
    }
    visit(section);
    // Both ends use exactly the same list, in the same order. Build the
    // snapshot only in the original conditional branch, on every render.
    const vars=[...captures].join(",");
    const component=step==="tools"?"WorkbenchPageTools":"WorkbenchPage"+step;
    const page=imports.filter(node=>neededImports.has(node)).map(node=>node.getText(tree)).join("\n")+
      "\nexport default function "+component+"({bindings}) {\n"+
      "const ["+vars+"]=bindings;\n"+actions.map(action=>action.getText(tree)).join("\n")+
      "\nreturn ("+section.getText(tree)+");\n}\n";
    pages.set(step,page);
    wrappers.push('const '+component+'=deferredPanel(()=>import(/* webpackChunkName: "workbench-step-'+
      (step==="tools"?"tools":groups.get(step))+'" */ "./packing-app.tsx?step='+step+'").then(module=>module.default),'+
      '{localeStep:"'+dictionary.get(step)+'"});');
    edits.push([section.getStart(tree),section.end,"<"+component+" bindings={["+vars+"]} />"]);
  }

  function find(node) {
    // Keep the containing section, status and back button mounted, including
    // during chunk failures. Callback bindings refresh with every order edit.
    if (ts.isJsxSelfClosingElement(node)&&node.tagName.getText(tree)==="WorkflowTools") {
      extract("tools",node); return;
    }
    if (ts.isJsxExpression(node.parent)&&ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken&&
        ts.isBinaryExpression(node.left)&&node.left.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken&&
        ts.isIdentifier(node.left.left)&&node.left.left.text==="workflowStep"&&ts.isNumericLiteral(node.left.right)) {
      const step=Number(node.left.right.text);
      if (groups.has(step)&&ts.isJsxElement(node.right)) { extract(step,node.right);return; }
    }
    ts.forEachChild(node,find);
  }
  find(app);
  if ([...groups.keys()].some(step=>!pages.has(step))) throw Error("Review workbench workflow boundaries");
  for (const [start,end,view] of edits.sort((a,b)=>b[0]-a[0])) source=source.slice(0,start)+view+source.slice(end);
  return {entry:source+"\n"+wrappers.join("\n")+"\n",pages};
}

export async function compileWorkbenchSteps(directory) {
  const source=await readFile(join("components",file),"utf8");
  const {entry,pages}=splitWorkbenchSteps(source);
  if(!pages.has("tools"))throw Error("Missing workbench tool boundary");
  await writeFile(join(directory,file),entry);
  for (const [step,page] of pages) await writeFile(join(directory,"workbench-step-"+step+".tsx"),page);
}
