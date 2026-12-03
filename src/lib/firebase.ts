import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

const provisioningApp =
  getApps().find((item) => item.name === 'staff-provisioning') ||
  initializeApp(firebaseConfig, 'staff-provisioning');
const provisioningAuth = getAuth(provisioningApp);

export async function provisionAuthUser(authEmail: string, password: string): Promise<string> {
  if (password.length < 6) {
    throw new Error('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
  }
  try {
    const credential = await createUserWithEmailAndPassword(provisioningAuth, authEmail, password);
    return credential.user.uid;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'กรุณาเปิดใช้งาน Email/Password Sign-in ใน Firebase Console (Authentication → Sign-in method → Email/Password) ก่อนสร้างบัญชีรหัสผ่านรายบุคคล'
      );
    }
    if (code === 'auth/email-already-in-use') {
      throw new Error('ชื่อผู้ใช้งาน (Username) นี้ถูกใช้สร้างบัญชีในระบบแล้ว');
    }
    if (code === 'auth/weak-password') {
      throw new Error('รหัสผ่านไม่ปลอดภัยเพียงพอ (ต้องมีอย่างน้อย 6 ตัวอักษร)');
    }
    if (code === 'auth/invalid-email') {
      throw new Error('รูปแบบชื่อผู้ใช้งานไม่ถูกต้อง กรุณาใช้ตัวอักษรภาษาอังกฤษ a-z, ตัวเลข, จุด หรือขีดล่าง');
    }
    throw err;
  } finally {
    await signOut(provisioningAuth).catch(() => undefined);
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
