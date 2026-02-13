// firebase-config.js

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, signInAnonymously } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, collection, addDoc, onSnapshot, doc, updateDoc, setDoc, getDoc, serverTimestamp, query, orderBy, deleteDoc, where, getDocs, limit, startAt, endAt, runTransaction, increment } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";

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
	const db = getFirestore(app);
	const auth = getAuth(app);
	const functions = getFunctions(app);
    const storage = getStorage(app);

export { app, db, auth, functions, storage };