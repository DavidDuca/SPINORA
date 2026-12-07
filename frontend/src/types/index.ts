export interface User { id: string; fullName: string; username: string; email: string; mobile: string; dateOfBirth: string; role: 'player' | 'admin'; status: string; verificationStatus: string; createdAt: string }
export interface Tx { _id: string; type: string; amount: number; previousBalance: number; newBalance: number; referenceId?: string; description: string; status: string; createdAt: string }
export interface Deposit { id: string; depositRequestId: string; requestedAmount: number; referenceNumber: string; paymentDate: string; paymentTime: string; hasReceipt: boolean; status: string; adminRemarks: string; reviewedAt?: string; createdAt: string }
export interface Withdrawal { id: string; withdrawalRequestId: string; requestedAmount: number; paymentProvider: string; accountName: string; accountNumber: string; status: string; adminRemarks: string; reviewedAt?: string; createdAt: string }
export interface GameInfo { id: string; name: string; description: string; kind: 'instant' | 'rounds'; status: 'available' | 'unavailable'; minBet: number; maxBet: number; config?: any }
export interface GameSessionView { id: string; gameId: string; bet: number; payout: number; outcome: any; status: string; createdAt: string }
export interface Notice { _id: string; type: string; title: string; message: string; read: boolean; createdAt: string }
export interface Page { page: number; limit: number; total: number; unread?: number }
