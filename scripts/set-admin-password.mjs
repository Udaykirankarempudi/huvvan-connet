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

const pw = await promptHidden('Enter new password for huvvan@admin (min 8 chars): ');
const confirm = await promptHidden('Confirm new password: ');

if (!pw || pw.length < 8) {
  console.error('Error: Password must be at least 8 characters.');
  process.exit(1);
}
if (pw !== confirm) {
  console.error('Error: Passwords do not match.');
  process.exit(1);
}

console.log('Updating existing huvvan@admin credentials via protected Convex internalMutation...');
try {
  const out = execFileSync(
    'npx',
    [
      'convex',
      'run',
      'nameAuth:configurePrimaryAdmin',
      JSON.stringify({ loginId: 'huvvan@admin', newPassword: pw }),
    ],
    { encoding: 'utf8' }
  );
  console.log(out.trim());
  console.log('Done! Log in at: http://localhost:5173/admin/login/');
} catch (err) {
  console.error('Failed to update credentials:', err?.stderr || err?.message);
  process.exit(1);
}

