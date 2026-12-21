import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyADzCYjIWO0W4t1iQ8ZrPl1oZXh32JA9iU",
  authDomain: "xmas-bingo-97dce.firebaseapp.com",
  databaseURL: "https://xmas-bingo-97dce-default-rtdb.asia-southeast1.firebasedatabase.app/",
  projectId: "xmas-bingo-97dce",
  storageBucket: "xmas-bingo-97dce.firebasestorage.app",
  messagingSenderId: "14698712393",
  appId: "1:14698712393:web:9af96f9a41c894b20cde98",
  measurementId: "G-RLF3MBL3T6"
};

export const db = getDatabase(initializeApp(firebaseConfig));