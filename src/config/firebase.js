// src/config/firebase.js
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
    apiKey: "AIzaSyB7vn_hqxOIbdi3NjF54_l_wUdHR166wxY",
    authDomain: "fila-atendimento-472912.firebaseapp.com",
    projectId: "fila-atendimento-472912",
    storageBucket: "fila-atendimento-472912.firebasestorage.app",
    messagingSenderId: "3576032082",
    appId: "1:3576032082:web:82a9beeef02344889da88b",
    measurementId: "G-MWVSPQWQBJ"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app);
export const storage = getStorage(app);