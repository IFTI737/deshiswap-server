/**
 * Gives the admin role to an account that already signed up on the website.
 *
 *   npm run make-admin -- someone@example.com
 */
import { connectDB, disconnectDB } from '../config/db';
import { USER_ROLES } from '../constants/roles';
import { User } from '../modules/user/user.model';

const main = async () => {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    throw new Error('Usage: npm run make-admin -- someone@example.com');
  }

  await connectDB();
  const user = await User.findOneAndUpdate({ email }, { $set: { role: USER_ROLES.ADMIN, sellerStatus: null } });
  if (!user) {
    throw new Error(`No account uses ${email}. Sign up on the website first.`);
  }
  console.log(`${email} is now an admin.`);
};

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
