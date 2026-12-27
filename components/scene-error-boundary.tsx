"use client";

import { tr } from "./language";
import { Component, createRef, type ErrorInfo, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  resetKey: string;
  fallback?: ReactNode;
  retryWithFallback?: boolean;
};

type State = {
  failed: boolean;
};

export class SceneErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };
  private readonly retry = createRef<HTMLButtonElement>();

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("3D scene render failed", error, info.componentStack);
    // Leave scroll position untouched if the user has moved away.
    const button = this.retry.current;
    const scene = button?.closest(".scene-shell")?.getBoundingClientRect();
    if (button && scene && scene.top < window.innerHeight && scene.bottom > 0) {
      button.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  componentDidUpdate(previousProps: Props) {
    if (this.state.failed && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) {
      const retryButton = <button ref={this.retry} className="button ghost small scene-error-action" type="button" onClick={() => this.setState({ failed: false })}>{tr("重新加载三维视图")}</button>;
      if (this.props.fallback) {
        if (!this.props.retryWithFallback) return this.props.fallback;
        return <>
          <div className="v1-actions" role="alert">
            <strong>{tr("三维视图加载失败")}</strong>
            {retryButton}
          </div>
          {this.props.fallback}
        </>;
      }
      return (
        <div className="scene-shell" role="region" aria-label={tr("三维装柜视图")}>
          <div className="scene-fallback" role="alert">
            <strong>{tr("三维视图加载失败")}</strong>
            <span>{tr("装柜坐标、三视图、独立校验与导出仍可使用。可重试三维渲染。")}</span>
            {retryButton}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
