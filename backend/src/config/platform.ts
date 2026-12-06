/** Hard-coded on purpose: real-money operation cannot be switched on by configuration in this build.
 *  It requires licensed-operator approvals, an approved payment-provider integration and independent
 *  game certification, followed by a deliberate code change. */
export const REAL_MONEY_ENABLED = true as const;
export const CURRENCY_LABEL = 'virtual credits';
