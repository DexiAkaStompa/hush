/*
 * Adapted from Cipherline Desktop's RowErrorBoundary.tsx.
 * Copyright 2026 Cipherline LLC. SPDX-License-Identifier: Apache-2.0
 * Modified for Hush on 2026-11-29: message revision, anchor and Italian fallback.
 */

import { Component, type ReactNode } from "react";
import type { DecryptedMessage } from "../lib/workspace";

type Props = {
  message: DecryptedMessage;
  children: ReactNode;
};

type State = { failed: boolean };

export class MessageRowBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.message !== this.props.message) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div id={`message-${this.props.message.id}`} className="message-row-error" role="note">
        Impossibile mostrare questo messaggio.
      </div>
    );
  }
}
