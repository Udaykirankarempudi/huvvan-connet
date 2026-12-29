import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(process.cwd());
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('Restricted Admin & Host Public Signup Enforcement', () => {
  it('redirects /admin/signup/ and /host/signup/ to their respective login pages', () => {
    const adminSignup = read('frontend/src/entries/adminSignup.tsx');
    const hostSignup = read('frontend/src/entries/hostSignup.tsx');
    expect(adminSignup).toContain("window.location.replace('/admin/login/')");
    expect(hostSignup).toContain("window.location.replace('/host/login/')");
    expect(adminSignup).not.toContain('NamePasswordAuthPage');
    expect(hostSignup).not.toContain('NamePasswordAuthPage');
  });

  it('shows only Student Signup on /signup.html', () => {
    const signupPage = read('frontend/src/pages/SignupPage.tsx');
    expect(signupPage).toContain('/student/signup/');
    expect(signupPage).not.toContain('/admin/signup/');
    expect(signupPage).not.toContain('/host/signup/');
  });

  it('hides Sign Up links and disables signup mode for Admin and Host in RoleClerkAuthPage', () => {
    const src = read('frontend/src/components/RoleClerkAuthPage.tsx');
    expect(src).toContain("const isLogin = mode === 'login' || role === 'admin' || role === 'host';");
    expect(src).toContain("isLogin && role === 'student'");
    expect(src).not.toContain("role === 'student' || role === 'host'");
  });

  it('rejects both admin and host roles in all public Clerk registration backend handlers', () => {
    const clerkActions = read('backend/convex/clerkActions.ts');
    const orchestrator = read('backend/convex/authOrchestrator.ts');
    expect(clerkActions).toContain("args.requestedRole === 'admin' || args.requestedRole === 'host'");
    const matches = orchestrator.match(/args\.requestedRole === 'admin' \|\| args\.requestedRole === 'host'/g) ?? [];
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });

  it('preserves independent Student Signup and Login pages', () => {
    const studentLogin = read('frontend/src/entries/studentLogin.tsx');
    const studentSignup = read('frontend/src/entries/studentSignup.tsx');
    expect(studentLogin).toContain('requireClerk={false}');
    expect(studentSignup).toContain('requireClerk={false}');
    expect(studentSignup).toContain('mode="signup"');
  });
});

