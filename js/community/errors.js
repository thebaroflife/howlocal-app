// A refusal from the backend. `code` is the short word it answers with ("full", "sign_in"); the screens
// turn it into a sentence.
export class CloudError extends Error {
  constructor(code) {
    super(code);
    this.name = "CloudError";
    this.code = code;
  }
}
