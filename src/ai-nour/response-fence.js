// Live sends turnComplete after an interrupted generation. Until that ordered
// boundary, queued chunks still belong to the old response, not the next one.
export class ResponseFence {
  epoch = 0;
  blocked = false;

  cancel(waitForBoundary) {
    this.epoch++;
    this.blocked ||= waitForBoundary;
  }

  complete() {
    this.blocked = false;
  }
}
