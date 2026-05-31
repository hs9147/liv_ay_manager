import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: 'AIzaSyBl7bowc9WwfBstnUdC2JRuGHf_YgrG-hQ',
  appId: '1:131608923919:web:df98ea20258a922a2ff87a',
  messagingSenderId: '131608923919',
  projectId: 'liv-ay',
  authDomain: 'liv-ay.firebaseapp.com',
  storageBucket: 'liv-ay.firebasestorage.app',
  measurementId: 'G-M7R4KXY6NF',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
