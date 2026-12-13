import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

/** Web config from Firebase console → Project settings → Your apps. These values are public by design;
 *  access is controlled by firestore.rules, not by keeping them secret. */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

// Every value must be filled in, and not left as the .env.example placeholder.
export const firebaseConfigured = Object.values(config).every((v) => v && !v.includes('your-project'))

const app = initializeApp(firebaseConfigured ? config : { apiKey: 'missing', projectId: 'missing' })
export const auth = getAuth(app)
// Offline cache: the app keeps working on a flaky connection and syncs when it's back.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true, // optional fields like placeId are simply left out
})
