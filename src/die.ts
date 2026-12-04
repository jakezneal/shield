/** A fatal error with a message for the user. The installer prints "error: <message>" and exits with the code. */
export class Die extends Error {
  code: number;
  constructor(message: string, code = 1) {
    super(message);
    this.code = code;
  }
}
