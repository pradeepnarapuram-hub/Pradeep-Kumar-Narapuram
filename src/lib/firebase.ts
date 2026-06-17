import { initializeApp } from "firebase/app";
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut 
} from "firebase/auth";
import { 
  getFirestore, 
  doc, 
  getDocFromServer,
  setDoc,
  deleteDoc,
  getDocs,
  collection,
  query,
  where,
  serverTimestamp
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { StudyDocument, Flashcard } from "../types";

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Error Handling Enum and Info Interface as required by Firebase skill
export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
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
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
    },
    operationType,
    path,
  };
  console.error("Firestore Error logged: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection to Firestore on startup as mandated
export async function validateConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("offline")) {
      console.warn("Firebase client is currently offline or connection failed. Moving to offline-only buffer mode.");
    }
  }
}

// Auth triggers
export async function loginWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Authentication popup failed:", error);
    throw error;
  }
}

export async function logoutUser() {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Logout failed:", error);
    throw error;
  }
}

// Helper to safely convert Firebase Timestamp or any date/string representations to ISO string
const getISOString = (val: any): string => {
  if (!val) return new Date().toISOString();
  if (typeof val.toDate === "function") {
    return val.toDate().toISOString();
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === "string") {
    return val;
  }
  return new Date().toISOString();
};

// Firestore operations of documents
export async function saveDocumentToFirestore(document: StudyDocument): Promise<void> {
  const path = `documents/${document.id}`;
  try {
    await setDoc(doc(db, "documents", document.id), {
      id: document.id,
      name: document.name,
      content: document.content,
      summary: document.summary || "",
      userId: document.userId,
      createdAt: serverTimestamp() // Documents are only created
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getDocumentsFromFirestore(userId: string): Promise<StudyDocument[]> {
  const path = "documents";
  try {
    const q = query(collection(db, "documents"), where("userId", "==", userId));
    const querySnapshot = await getDocs(q);
    const docsList: StudyDocument[] = [];
    querySnapshot.forEach((fireDoc) => {
      const data = fireDoc.data();
      docsList.push({
        id: data.id,
        name: data.name,
        content: data.content,
        summary: data.summary || "",
        userId: data.userId,
        createdAt: getISOString(data.createdAt)
      });
    });
    return docsList;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function deleteDocumentFromFirestore(docId: string): Promise<void> {
  const path = `documents/${docId}`;
  try {
    await deleteDoc(doc(db, "documents", docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Firestore operations of cards
export async function saveCardToFirestore(card: Flashcard, isUpdate = false): Promise<void> {
  const path = `cards/${card.id}`;
  try {
    await setDoc(doc(db, "cards", card.id), {
      id: card.id,
      userId: card.userId,
      documentId: card.documentId || "",
      front: card.front,
      back: card.back,
      easiness: Number(card.easiness),
      interval: Number(card.interval),
      repetitions: Number(card.repetitions),
      nextReview: card.nextReview ? new Date(card.nextReview) : new Date(),
      createdAt: isUpdate ? new Date(card.createdAt) : serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getCardsFromFirestore(userId: string): Promise<Flashcard[]> {
  const path = "cards";
  try {
    const q = query(collection(db, "cards"), where("userId", "==", userId));
    const querySnapshot = await getDocs(q);
    const cardsList: Flashcard[] = [];
    querySnapshot.forEach((fireDoc) => {
      const data = fireDoc.data();
      cardsList.push({
        id: data.id,
        userId: data.userId,
        documentId: data.documentId || "",
        front: data.front,
        back: data.back,
        easiness: Number(data.easiness) || 2.5,
        interval: Number(data.interval) || 0,
        repetitions: Number(data.repetitions) || 0,
        nextReview: getISOString(data.nextReview),
        createdAt: getISOString(data.createdAt),
        updatedAt: getISOString(data.updatedAt)
      });
    });
    return cardsList;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function deleteCardFromFirestore(cardId: string): Promise<void> {
  const path = `cards/${cardId}`;
  try {
    await deleteDoc(doc(db, "cards", cardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
