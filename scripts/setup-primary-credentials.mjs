import readline from 'node:readline';
import { execFileSync } from 'node:child_process';

function promptHidden(label) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    const origWrite = rl._writeToOutput;
    rl._writeToOutput = function (str) {
      if (str.includes('\n') || str.includes('\r')) {
        origWrite.call(this, str);
      } else {
        origWrite.call(this, '*');
      }
    };
    rl.question(label, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function promptConfirmedPassword(accountLabel) {
  const pw = await promptHidden(`Enter new password for ${accountLabel} (min 8 chars): `);
  const confirm = await promptHidden(`Confirm new password for ${accountLabel}: `);
  if (!pw || pw.length < 8) {
    console.error(`Error: Password for ${accountLabel} must be at least 8 characters.`);
    process.exit(1);
  }
  if (pw !== confirm) {
    console.error(`Error: Passwords for ${accountLabel} do not match.`);
    process.exit(1);
  }
  return pw;
}

console.log('=== HUVVAN CONNECT — Private Primary Credentials Setup ===\n');

const adminPw = await promptConfirmedPassword('huvvan@adminmain (Admin)');
const hostPw = await promptConfirmedPassword('huvvan@hostmain (Host)');

console.log('\n1/2 Updating existing primary Admin to huvvan@adminmain...');
try {
  const outAdmin = execFileSync(
    'npx',
    [
      'convex',
      'run',
      'nameAuth:configurePrimaryAdmin',
      JSON.stringify({ loginId: 'huvvan@adminmain', newPassword: adminPw }),
    ],
    { encoding: 'utf8' }
  );
  console.log(outAdmin.trim());
} catch (err) {
  console.error('Failed to configure primary Admin:', err?.stderr || err?.message);
  process.exit(1);
}

console.log('\n2/2 Creating/updating primary Host huvvan@hostmain...');
try {
  const outHost = execFileSync(
    'npx',
    [
      'convex',
      'run',
      'nameAuth:configurePrimaryHost',
      JSON.stringify({ loginId: 'huvvan@hostmain', newPassword: hostPw, fullName: 'HUVVAN Primary Host' }),
    ],
    { encoding: 'utf8' }
  );
  console.log(outHost.trim());
} catch (err) {
  console.error('Failed to configure primary Host:', err?.stderr || err?.message);
  process.exit(1);
}

console.log('\nDone! No passwords were logged or stored in plaintext.');
console.log('  Admin login:   http://localhost:5173/admin/login/   (huvvan@adminmain)');
console.log('  Host login:    http://localhost:5173/host/login/    (huvvan@hostmain)');
console.log('  Student login: http://localhost:5173/student/login/');

