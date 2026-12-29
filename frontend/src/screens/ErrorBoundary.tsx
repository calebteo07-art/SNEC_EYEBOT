import React from "react";
import { Crash } from "@/components/lost/Crash.tsx";

interface Props {
  children: React.ReactNode;
}

/** What catches a crash that no route's own error.tsx did: sign-in, check-in, the shell itself.
 *  It has the whole page. The crash page logs the error beside the code it shows. */
export class ErrorBoundary extends React.Component<Props, { crash: { error: unknown } | null }> {
  state = { crash: null as { error: unknown } | null };

  static getDerivedStateFromError(error: unknown) {
    return { crash: { error } };
  }

  render() {
    return this.state.crash ? <main id="main"><Crash error={this.state.crash.error} /></main> : this.props.children;
  }
}
