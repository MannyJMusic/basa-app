import { TestUtils, withEmptyTestDatabase } from './helpers/test-utils';

const sendMemberInvitationEmail = jest.fn();
const sendPasswordResetEmail = jest.fn();
jest.mock('@/lib/basa-emails', () => ({
  INVITATION_LINK_DAYS: 7,
  sendMemberInvitationEmail: (...a: unknown[]) => sendMemberInvitationEmail(...a),
  sendPasswordResetEmail: (...a: unknown[]) => sendPasswordResetEmail(...a),
}));
let mockSession: any = null;
jest.mock('@/lib/auth', () => ({ auth: async () => mockSession }));

import { accountSummaries, memberAccount, sendAccountLink, STAFF_RESET_ACTION } from '@/lib/member-account';
import { INVITATION_ACTION } from '@/lib/member-invitations';
import { GET, POST } from '@/app/api/admin/members/[id]/account/route';

const HOUR = 60 * 60 * 1000;

/** The member record's account panel: one Send button, and the account's state decides what it sends. */
describe('Member account from the record', () => {
  beforeEach(() => {
    mockSession = null;
    sendMemberInvitationEmail.mockReset().mockResolvedValue(undefined);
    sendPasswordResetEmail.mockReset().mockResolvedValue({ success: true, messageId: 'x' });
  });

  async function person(prisma: any, email: string, user: Record<string, unknown> = {}, membershipStatus = 'ACTIVE') {
    const u = await prisma.user.create({
      data: { email, firstName: 'Pat', role: 'GUEST', isActive: false, accountStatus: 'INACTIVE', ...user },
    });
    return prisma.member.create({ data: { userId: u.id, membershipStatus: membershipStatus as any } });
  }
  const setUp = { hashedPassword: 'x', isActive: true, accountStatus: 'ACTIVE' };
  const admin = (prisma: any) => TestUtils.createTestUser(prisma, `admin-${Math.random()}@test.test`, 'ADMIN');

  it('sends an invitation to an account that was never set up, and shows it in the record', withEmptyTestDatabase(async ({ database: { prisma } }: any) => {
    const a = await admin(prisma);
    const m = await person(prisma, 'new@test.test');
    expect(await memberAccount(m.id)).toMatchObject({ state: 'NOT_SET_UP', sends: 'invitation', lastInvitedAt: null, linkExpiresAt: null, history: [] });

    expect(await sendAccountLink(m.id, a.id)).toEqual({ ok: true, sent: 'invitation', email: 'new@test.test' });

    const after = await memberAccount(m.id);
    expect(after).toMatchObject({ state: 'NOT_SET_UP', sends: 'invitation', invitations: 1 });
    expect(after!.lastInvitedAt).not.toBeNull();
    expect(new Date(after!.linkExpiresAt!).getTime()).toBeGreaterThan(Date.now() + 6 * 24 * HOUR);
    expect(after!.history).toEqual([expect.objectContaining({ text: 'Invitation emailed to new@test.test', by: 'ADMIN User' })]);
    expect(sendPasswordResetEmail).not.toHaveBeenCalled();
  }));

  it('sends a 24-hour reset link to an account that is set up', withEmptyTestDatabase(async ({ database: { prisma } }: any) => {
    const a = await admin(prisma);
    const m = await person(prisma, 'ready@test.test', setUp);
    expect(await sendAccountLink(m.id, a.id)).toEqual({ ok: true, sent: 'reset', email: 'ready@test.test' });

    const u = await prisma.user.findUnique({ where: { id: m.userId } });
    const hours = (u.resetTokenExpiry.getTime() - Date.now()) / HOUR;
    expect(hours).toBeGreaterThan(23.9); expect(hours).toBeLessThan(24.1);
    expect(u.hashedPassword).toBe('x');
    expect(sendPasswordResetEmail.mock.calls[0][2]).toContain(`token=${u.resetToken}`);
    expect(sendPasswordResetEmail.mock.calls[0][2]).not.toContain('claim=1');
    expect(sendMemberInvitationEmail).not.toHaveBeenCalled();
    expect(await prisma.auditLog.count({ where: { action: STAFF_RESET_ACTION, entityId: m.userId, userId: a.id } })).toBe(1);
  }));

  it('sends nothing to a lapsed member or an account that was turned off', withEmptyTestDatabase(async ({ database: { prisma } }: any) => {
    const a = await admin(prisma);
    const lapsed = await person(prisma, 'lapsed@test.test', {}, 'EXPIRED');
    const off = await person(prisma, 'off@test.test', { ...setUp, isActive: false });
    const suspended = await person(prisma, 'suspended@test.test', { ...setUp, accountStatus: 'SUSPENDED' });
    for (const m of [lapsed, off, suspended]) {
      expect(await sendAccountLink(m.id, a.id)).toMatchObject({ ok: false, status: 409 });
      expect((await prisma.user.findUnique({ where: { id: m.userId } })).resetToken).toBeNull();
    }
    expect(await sendAccountLink('nobody', a.id)).toMatchObject({ ok: false, status: 404 });
    expect(sendMemberInvitationEmail).not.toHaveBeenCalled();
    expect(sendPasswordResetEmail).not.toHaveBeenCalled();
  }));

  it('reports a failed send as failed and records nothing', withEmptyTestDatabase(async ({ database: { prisma } }: any) => {
    const a = await admin(prisma);
    const fresh = await person(prisma, 'new@test.test');
    const ready = await person(prisma, 'ready@test.test', setUp);
    sendMemberInvitationEmail.mockRejectedValueOnce(new Error('mailgun down'));
    sendPasswordResetEmail.mockResolvedValueOnce({ success: false, error: 'mailgun down' });
    expect(await sendAccountLink(fresh.id, a.id)).toMatchObject({ ok: false, status: 502 });
    expect(await sendAccountLink(ready.id, a.id)).toMatchObject({ ok: false, status: 502 });
    expect(await prisma.auditLog.count({ where: { action: { in: [INVITATION_ACTION, STAFF_RESET_ACTION] } } })).toBe(0);
  }));

  it('is for admins only, and never returns the token or the password hash', withEmptyTestDatabase(async ({ database: { prisma } }: any) => {
    const a = await admin(prisma);
    const m = await person(prisma, 'new@test.test');
    const ctx = { params: Promise.resolve({ id: m.id }) };
    const call = (h: typeof GET) => h({} as any, ctx);

    expect((await call(GET)).status).toBe(401);
    expect((await call(POST)).status).toBe(401);
    mockSession = { user: { id: m.userId, role: 'MEMBER' } };
    expect((await call(GET)).status).toBe(403);
    expect((await call(POST)).status).toBe(403);
    expect(sendMemberInvitationEmail).not.toHaveBeenCalled();

    mockSession = { user: { id: a.id, role: 'ADMIN' } };
    const res = await call(POST);
    expect(res.status).toBe(200);
    const text = JSON.stringify(await res.json());
    const u = await prisma.user.findUnique({ where: { id: m.userId } });
    expect(text).toContain('"sent":"invitation"');
    expect(text).not.toContain(u.resetToken);
    expect(text).not.toContain('hashedPassword');
    expect(Object.keys((await accountSummaries([m.userId])).get(m.userId)!).sort()).toEqual(['invitations', 'lastInvitedAt', 'lastLogin', 'linkExpiresAt', 'state']);
  }));
});
