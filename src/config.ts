export const TODAY = "2027-01-11";
export const AT_RISK_WORKING_DAYS = 2;
export const PICK_LIMIT = 10;

export const SERVICES = {
  POLICE_CERT: { label: "Police certificate", targetDays: 10 },
  APOSTILLE: { label: "Apostille", targetDays: 7 },
  FINGERPRINT: { label: "Fingerprint check", targetDays: 3 },
} as const;

export type ServiceCode = keyof typeof SERVICES;

export function now(): Date {
  const clock = new Date();
  const [year, month, day] = TODAY.split("-").map(Number);
  return new Date(
    Date.UTC(
      year,
      month - 1,
      day,
      clock.getUTCHours(),
      clock.getUTCMinutes(),
      clock.getUTCSeconds(),
      clock.getUTCMilliseconds()
    )
  );
}
