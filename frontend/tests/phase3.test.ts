import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  adminResetPasswordSchema,
  createUserFormSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  updatePasswordSchema,
} from '../src/lib/validation';
import { NAVIGATION_ITEMS } from '../src/config/navigation';

test('loginSchema rejects invalid email or short password and accepts valid credentials', () => {
  const bad = loginSchema.safeParse({ email: 'invalido', password: '123' });
  assert.equal(bad.success, false);

  const ok = loginSchema.safeParse({
    email: 'admin@unilicungo.ac.mz',
    password: 'Password123',
  });
  assert.equal(ok.success, true);
});

test('forgotPasswordSchema and resetPasswordSchema validate recovery payloads', () => {
  assert.equal(forgotPasswordSchema.safeParse({ email: 'bad' }).success, false);
  assert.equal(
    forgotPasswordSchema.safeParse({ email: 'docente@unilicungo.ac.mz' }).success,
    true
  );

  const mismatch = resetPasswordSchema.safeParse({
    email: 'docente@unilicungo.ac.mz',
    token: 'TOKEN123',
    password: 'Password123',
    password_confirmation: 'Different123',
  });
  assert.equal(mismatch.success, false);

  const valid = resetPasswordSchema.safeParse({
    email: 'docente@unilicungo.ac.mz',
    token: 'TOKEN123',
    password: 'Password123',
    password_confirmation: 'Password123',
  });
  assert.equal(valid.success, true);
});

test('updatePasswordSchema and adminResetPasswordSchema enforce confirmation match', () => {
  assert.equal(
    updatePasswordSchema.safeParse({
      current_password: 'OldPassword1',
      password: 'NewPassword1',
      password_confirmation: 'Mismatch1',
    }).success,
    false
  );

  assert.equal(
    updatePasswordSchema.safeParse({
      current_password: 'OldPassword1',
      password: 'NewPassword1',
      password_confirmation: 'NewPassword1',
    }).success,
    true
  );

  assert.equal(
    adminResetPasswordSchema.safeParse({
      password: 'NewPassword1',
      password_confirmation: 'NewPassword1',
    }).success,
    true
  );
});

test('createUserFormSchema enforces scope links per institutional role', () => {
  const createSchema = createUserFormSchema('create');

  const directorWithoutCourse = createSchema.safeParse({
    name: 'Director Teste',
    email: 'director@unilicungo.ac.mz',
    password: 'Password123',
    role: 'director',
    is_active: true,
    course_id: null,
  });
  assert.equal(directorWithoutCourse.success, false);

  const directorWithCourse = createSchema.safeParse({
    name: 'Director Teste',
    email: 'director@unilicungo.ac.mz',
    password: 'Password123',
    role: 'director',
    is_active: true,
    course_id: 2,
  });
  assert.equal(directorWithCourse.success, true);

  const chefeWithoutDept = createSchema.safeParse({
    name: 'Chefe Teste',
    email: 'chefe@unilicungo.ac.mz',
    password: 'Password123',
    role: 'chefe',
    is_active: true,
    department_id: null,
  });
  assert.equal(chefeWithoutDept.success, false);

  const docenteWithoutTeacher = createSchema.safeParse({
    name: 'Docente Teste',
    email: 'docente@unilicungo.ac.mz',
    password: 'Password123',
    role: 'docente',
    is_active: true,
    teacher_id: null,
  });
  assert.equal(docenteWithoutTeacher.success, false);

  const editSchema = createUserFormSchema('edit');
  const editAdmin = editSchema.safeParse({
    name: 'Admin Actualizado',
    email: 'admin@unilicungo.ac.mz',
    password: '',
    role: 'admin',
    is_active: true,
  });
  assert.equal(editAdmin.success, true);
});

test('navigation matrix restricts /app/utilizadores to admin and exposes /app/conta to all staff', () => {
  const usersNav = NAVIGATION_ITEMS.find((i) => i.path === '/app/utilizadores');
  if (!usersNav) assert.fail('usersNav missing');
  assert.deepEqual(usersNav.roles, ['admin']);

  const rolesNav = NAVIGATION_ITEMS.find((i) => i.path === '/app/perfis');
  if (!rolesNav) assert.fail('rolesNav missing');
  assert.equal(rolesNav.roles.includes('admin'), true);
  assert.equal(rolesNav.roles.includes('docente'), false);

  const accountNav = NAVIGATION_ITEMS.find((i) => i.path === '/app/conta');
  if (!accountNav) assert.fail('accountNav missing');
  assert.equal(accountNav.roles.length, 6);
});

test('auth layer never stores tokens in localStorage or sessionStorage', () => {
  const root = process.cwd();
  const httpFile = fs.readFileSync(
    path.join(root, 'frontend/src/lib/http.ts'),
    'utf8'
  );
  const authContextFile = fs.readFileSync(
    path.join(root, 'frontend/src/contexts/AuthContext.tsx'),
    'utf8'
  );
  const authServiceFile = fs.readFileSync(
    path.join(root, 'frontend/src/services/auth.service.ts'),
    'utf8'
  );

  for (const content of [httpFile, authContextFile, authServiceFile]) {
    assert.equal(content.includes('localStorage'), false);
    assert.equal(content.includes('sessionStorage'), false);
  }
  assert.equal(httpFile.includes("credentials: 'include'"), true);
});
