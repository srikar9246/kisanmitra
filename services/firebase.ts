import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Ensure app is only initialized once
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
  try {
    // Get the firestore instance AFTER initialization
    const firestoreInstance = firebase.firestore();

    // Enhance Firestore connection reliability to prevent 'unavailable' errors.
    // By forcing long-polling, we create a more stable connection in restrictive
    // network environments (like firewalls) that might block the default WebSockets.
    firestoreInstance.settings({
      experimentalForceLongPolling: true,
    });

    // Also, enable offline persistence to allow the app to function with
    // intermittent connectivity by caching data locally.
    firestoreInstance.enablePersistence().catch((err) => {
      if (err.code === 'failed-precondition') {
        console.warn(
          'Firestore persistence failed: Multiple tabs open, persistence can only be enabled in one tab at a time.',
        );
      } else if (err.code === 'unimplemented') {
        console.warn('Firestore persistence not supported in this browser.');
      }
    });
  } catch (error) {
    console.error('Could not apply Firestore settings', error);
  }
}

const auth = firebase.auth();
const firestore = firebase.firestore();

export { auth, firestore };
