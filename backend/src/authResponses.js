import jwt from 'jsonwebtoken';
export const publicUser = ({ id, email, name, phone, role }) => ({ id, email, name, phone, role });
export const registrationResponse = () => ({ verificationRequired: true });
export const loginResponse = (user, secret, sessionId, env = process.env) => ({
  user: publicUser(user),
  token: jwt.sign({ sub: user.id, ver: user.sessionVersion ?? 0, sid: sessionId }, secret, {
    algorithm: 'HS256',
    expiresIn: '1d',
    issuer: env.JWT_ISSUER || 'baytibite-api',
    audience: env.JWT_AUDIENCE || 'baytibite-app',
  }),
});
