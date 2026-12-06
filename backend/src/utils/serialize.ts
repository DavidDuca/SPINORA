export const publicUser = (u: any) => ({
  id: u.id, fullName: u.fullName, username: u.username, email: u.email, mobile: u.mobile,
  dateOfBirth: u.dateOfBirth, role: u.role, status: u.status, verificationStatus: u.verificationStatus, createdAt: u.createdAt,
});
