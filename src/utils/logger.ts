export type Logger = {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
  error: (obj: object, msg?: string) => void;
};

export const silentLogger: Logger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};
