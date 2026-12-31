import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User, Agency } from "#models/index.js";
import { recordLoginEvent } from "#services/loginEvent.service.js";
import { AppError } from "#utils/AppError.js";

// Checked when there's no active account, so an unknown email takes as long to
// reject as a wrong password. It's the hash of a random value nobody knows, and
// its cost (10) must match the one in user.model.js.
const DUMMY_PASSWORD_HASH = "$2b$10$TDt0kABQMl2nwGDWc/T1NeqG3YOq/Mq8op5W6Qj0W5NJMPcuk3P.e";

export const login = async ({ email, password, ip, userAgent }) => {
  const user = await User.scope("withPassword").findOne({
    where: { email },
    include: [{ model: Agency, attributes: ["code", "name"] }],
  });

  const isActive = user?.status === "active";
  const passwordMatches = await bcrypt.compare(password, isActive ? user.password : DUMMY_PASSWORD_HASH);
  const isValid = isActive && passwordMatches;
  await recordLoginEvent({ user, success: isValid, ip, userAgent });
  if (!isValid) {
    throw new AppError("Invalid email or password", 401);
  }

  await user.update({ lastLoginAt: new Date() });

  const token = jwt.sign(
    { id: user.id, role: user.role, agencyId: user.agencyId, agencyCode: user.Agency?.code || null, tokenVersion: user.tokenVersion },
    process.env.JWT_SECRET,
    { expiresIn: "8h" }
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      agency: user.Agency?.code || null,
      mustChangePassword: user.mustChangePassword,
    },
  };
};
