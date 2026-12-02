/** Coordinates cancellation with the point where a paid request may be sent. */
export class CanvasCancellationGate {
  private state: "preparing" | "cancelled" | "submitting" = "preparing";

  cancel(): boolean {
    if (this.state !== "preparing") return false;
    this.state = "cancelled";
    return true;
  }

  check(): void {
    if (this.state === "cancelled") throw new CanvasCancelledError();
  }

  beginSubmission(): void {
    this.check();
    this.state = "submitting";
  }
}

export class CanvasCancelledError extends Error {
  constructor() { super("视频生成已在提交前取消，未消耗积分。"); }
}
