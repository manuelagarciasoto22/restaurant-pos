// An expected business error (e.g. a duplicated name). Its message is written for
// the user and is shown as-is. Any other error is a bug and stays in the log.
export class AppError extends Error {}
