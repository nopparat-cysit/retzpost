/**
 * RETZPOST AUTHENTICATION SERVICE
 * 
 * Manages user accounts, session state, credential validation,
 * password hashing/storage simulation, and integration with the AppShell.
 */

import { signOut } from 'next-auth/react';
import { AuthUser, RegisterInput, AuthResponse } from './auth-types';

export const AUTH_SESSION_KEY = 'retzpost_auth_session';
export const REGISTERED_USERS_KEY = 'retzpost_registered_users';
export const AUTH_CHANGE_EVENT = 'retzpost:auth-state-change';

interface StoredAccount {
  user: AuthUser;
  passwordHash: string; // Plaintext or simulated hash for local-first testing
}

// Default Seed Accounts
const DEFAULT_ACCOUNTS: StoredAccount[] = [
  {
    user: {
      id: 'usr_losstary',
      email: 'losstary@gmail.com',
      username: 'losstary',
      name: 'Nopparat Losstary',
      role: 'Owner',
      avatarBg: 'bg-brand-indigo',
      avatarText: 'NL',
      activeWorkspaceId: 'ws_main',
      createdAt: '2026-01-01T00:00:00Z',
    },
    passwordHash: '123123123',
  },
  {
    user: {
      id: 'usr_superadmin',
      email: 'superadmin@retzpost.io',
      username: 'superadmin',
      name: 'Super Admin',
      role: 'Owner',
      avatarBg: 'bg-purple-900',
      avatarText: 'SA',
      activeWorkspaceId: 'ws_main',
      createdAt: '2026-01-01T00:00:00Z',
    },
    passwordHash: 'SuperAdmin2026!',
  },
  {
    user: {
      id: 'usr_manager',
      email: 'demo.manager@gmail.com',
      username: 'demomanager',
      name: 'Demo Manager',
      role: 'Manager',
      avatarBg: 'bg-brand-indigo',
      avatarText: 'DM',
      activeWorkspaceId: 'ws_main',
      createdAt: '2026-01-15T09:00:00Z',
    },
    passwordHash: 'Password123!',
  },
  {
    user: {
      id: 'usr_owner',
      email: 'demo.owner@gmail.com',
      username: 'demoowner',
      name: 'Demo Owner',
      role: 'Owner',
      avatarBg: 'bg-accent-terracotta',
      avatarText: 'DO',
      activeWorkspaceId: 'ws_creator',
      createdAt: '2026-02-01T10:30:00Z',
    },
    passwordHash: 'Password123!',
  },
];

let memoryAccounts: StoredAccount[] = [...DEFAULT_ACCOUNTS];
let memorySession: AuthUser | null = null;

export function resetMemoryAccounts(): void {
  memoryAccounts = [...DEFAULT_ACCOUNTS];
  memorySession = null;
}

/**
 * Get all accounts from localStorage, initializing with defaults if empty
 */
export function getStoredAccounts(): StoredAccount[] {
  if (typeof window === 'undefined') return memoryAccounts;
  try {
    const raw = window.localStorage.getItem(REGISTERED_USERS_KEY);
    let accounts: StoredAccount[] = [];
    if (!raw) {
      accounts = [...DEFAULT_ACCOUNTS];
      window.localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(accounts));
      return accounts;
    }
    accounts = JSON.parse(raw);
    if (!Array.isArray(accounts)) accounts = [];

    // Ensure losstary@gmail.com exists and has password 123123123
    const losstaryAcc = DEFAULT_ACCOUNTS.find(a => a.user.email.toLowerCase() === 'losstary@gmail.com');
    if (losstaryAcc) {
      const idx = accounts.findIndex(a => a.user.email.toLowerCase() === 'losstary@gmail.com');
      if (idx === -1) {
        accounts.unshift(losstaryAcc);
        window.localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(accounts));
      } else if (accounts[idx].passwordHash !== '123123123') {
        accounts[idx].passwordHash = '123123123';
        window.localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(accounts));
      }
    }
    return accounts;
  } catch {
    return memoryAccounts;
  }
}

/**
 * Save accounts to localStorage
 */
function saveStoredAccounts(accounts: StoredAccount[]): void {
  memoryAccounts = accounts;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(accounts));
  } catch (err) {
    console.error('Failed to save accounts:', err);
  }
}

/**
 * Get the currently logged-in user
 */
export function getCurrentUser(): AuthUser | null {
  if (typeof window === 'undefined') return memorySession;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
    return memorySession;
  } catch {
    return memorySession;
  }
}

/**
 * Set active user session and broadcast change
 */
export function setCurrentUser(user: AuthUser | null): void {
  memorySession = user;
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(AUTH_SESSION_KEY);
    }
    window.dispatchEvent(new CustomEvent(AUTH_CHANGE_EVENT, { detail: { user } }));
  } catch (err) {
    console.error('Failed to set current user session:', err);
  }
}

/**
 * Subscribe to auth session changes
 */
export function subscribeToAuthChange(callback: (user: AuthUser | null) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<{ user: AuthUser | null }>;
    callback(customEvent.detail ? customEvent.detail.user : null);
  };

  window.addEventListener(AUTH_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener(AUTH_CHANGE_EVENT, handler);
  };
}

/**
 * Log in using Gmail or Username
 */
export function loginUser(identifier: string, password: string, locale?: string): AuthResponse {
  const accounts = getStoredAccounts();
  const cleanId = identifier.trim().toLowerCase();

  const found = accounts.find(
    (acc) =>
      acc.user.email.toLowerCase() === cleanId ||
      acc.user.username.toLowerCase() === cleanId.replace(/^@/, '')
  );

  if (!found) {
    return {
      success: false,
      message: locale === 'en' ? 'User account or email not found. Please check again or register.' : 'ไม่พบบัญชีผู้ใช้งานหรืออีเมลนี้ในระบบ กรุณาตรวจสอบอีกครั้งหรือกดสมัครสมาชิก',
      messageEn: 'User account or email not found. Please check again or register.',
    };
  }

  if (found.passwordHash !== password) {
    return {
      success: false,
      message: locale === 'en' ? 'Invalid password. Please try again or click "Forgot Password".' : 'รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง หรือคลิก "ลืมรหัสผ่าน"',
      messageEn: 'Invalid password. Please try again or click "Forgot Password".',
    };
  }

  // Set session
  setCurrentUser(found.user);

  return {
    success: true,
    message: locale === 'en' ? `Welcome back, ${found.user.name}!` : `ยินดีต้อนรับกลับ, ${found.user.name}!`,
    messageEn: `Welcome back, ${found.user.name}!`,
    user: found.user,
  };
}

/**
 * Log in asynchronously using server-side endpoint with local fallback
 */
export async function loginUserAsync(identifier: string, password: string, locale?: string): Promise<AuthResponse> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    const data = await res.json();
    if (data.success && data.user) {
      setCurrentUser(data.user);
      return data;
    }
    if (res.status === 401 || res.status === 403) {
      return data;
    }
  } catch {
    // network or offline fallback
  }
  return loginUser(identifier, password, locale);
}

/**
 * Register a new user
 */
export function registerUser(input: RegisterInput, locale?: string): AuthResponse {
  const accounts = getStoredAccounts();
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanUsername = input.username.trim().replace(/^@/, '').toLowerCase();

  // Validate unique email
  if (accounts.some((acc) => acc.user.email.toLowerCase() === cleanEmail)) {
    return {
      success: false,
      message: locale === 'en' ? 'This email is already registered. Please sign in or use another email.' : 'อีเมล Gmail นี้ถูกใช้สมัครสมาชิกไปแล้ว กรุณาใช้อีเมลอื่นหรือเข้าสู่ระบบ',
      messageEn: 'This email is already registered. Please sign in or use another email.',
    };
  }

  // Validate unique username
  if (accounts.some((acc) => acc.user.username.toLowerCase() === cleanUsername)) {
    return {
      success: false,
      message: locale === 'en' ? `Username @${cleanUsername} is already taken. Please choose another.` : `ชื่อผู้ใช้ @${cleanUsername} มีผู้อื่นใช้แล้ว กรุณาเลือกชื่อผู้ใช้อื่น`,
      messageEn: `Username @${cleanUsername} is already taken. Please choose another.`,
    };
  }

  // Create Initials
  const displayUsername = input.username.trim().replace(/^@/, '');
  const avatarText = displayUsername.slice(0, 2).toUpperCase();

  const newUser: AuthUser = {
    id: `usr_${Date.now()}`,
    email: cleanEmail,
    username: cleanUsername,
    name: displayUsername,
    role: 'Creator',
    avatarBg: 'bg-brand-indigo',
    avatarText,
    activeWorkspaceId: 'ws_capitalone',
    createdAt: new Date().toISOString(),
  };

  accounts.push({
    user: newUser,
    passwordHash: input.password,
  });

  saveStoredAccounts(accounts);
  setCurrentUser(newUser);

  return {
    success: true,
    message: locale === 'en' ? 'User account created and signed in successfully.' : 'สร้างบัญชีผู้ใช้ใหม่และเข้าสู่ระบบเรียบร้อยแล้ว',
    messageEn: 'User account created and signed in successfully.',
    user: newUser,
  };
}

/**
 * Reset password for a registered email
 */
export function resetUserPassword(
  email: string,
  newPassword: string,
  locale?: string
): { success: boolean; message: string; messageEn?: string } {
  const accounts = getStoredAccounts();
  const cleanEmail = email.trim().toLowerCase();

  const index = accounts.findIndex((acc) => acc.user.email.toLowerCase() === cleanEmail);

  if (index === -1) {
    return {
      success: false,
      message: locale === 'en' ? 'No account associated with this email.' : 'ไม่พบบัญชีที่ผูกกับอีเมลนี้ในระบบ',
      messageEn: 'No account associated with this email.',
    };
  }

  accounts[index].passwordHash = newPassword;
  saveStoredAccounts(accounts);

  return {
    success: true,
    message: 'เปลี่ยนรหัสผ่านใหม่เรียบร้อยแล้ว สามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที',
  };
}

/**
 * Check if an email is registered
 */
export function isEmailRegistered(email: string): boolean {
  const accounts = getStoredAccounts();
  const cleanEmail = email.trim().toLowerCase();
  return accounts.some((acc) => acc.user.email.toLowerCase() === cleanEmail);
}

/**
 * Log out current session
 */
export async function logoutUser(): Promise<void> {
  setCurrentUser(null);
  if (typeof window !== 'undefined') {
    await signOut({ redirect: false }).catch(() => null);
  }
}

/**
 * Synchronize session from NextAuth (e.g. Google OAuth sign-in) into client session state
 */
export async function syncSessionFromNextAuth(): Promise<AuthUser | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/api/auth/session');
    if (!res.ok) return null;
    const session = await res.json();
    if (session?.user?.email) {
      const u = session.user;
      const displayName = u.name || u.email.split('@')[0];
      const current = getCurrentUser();
      if (current && current.email.toLowerCase() === u.email.toLowerCase()) {
        return current;
      }
      const roleMap: Record<string, 'Owner' | 'Manager' | 'Creator'> = {
        SUPER_ADMIN: 'Owner',
        ADMIN: 'Manager',
        USER: 'Creator',
      };
      const authUser: AuthUser = {
        id: u.id || `usr_${Date.now()}`,
        email: u.email,
        username: u.email.split('@')[0],
        name: displayName,
        role: roleMap[u.systemRole] || 'Creator',
        avatarBg: 'bg-brand-indigo',
        avatarText: (displayName.slice(0, 2) || 'RP').toUpperCase(),
        activeWorkspaceId: u.workspaceId || 'ws_main',
        createdAt: new Date().toISOString(),
      };
      setCurrentUser(authUser);
      return authUser;
    }
  } catch {
    // network or offline fallback
  }
  return null;
}

