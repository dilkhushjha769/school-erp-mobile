# School app

## Run
    npm install
    npx expo start
Scan the QR code with Expo Go (it must support this project's Expo SDK 58), or press `a` / `i` for an emulator.

## Where things are
- src/app        screens (Expo Router); (tabs) holds the bottom bar
- src/ui         colours, fonts, shared components
- src/data.js    sample data, replace with your API
- src/store.js   to-do and assignment state (not saved after restart)

## Before launch
- Login, backend and data saving
- NOW in data.js is a fixed demo time; use the real clock
- Month.js is set to December 2026; make it follow the date
- Bus screen is an illustration; connect react-native-maps and live GPS
- Teacher and admin screens
- Documents, leave, complaints and receipts stay on the phone: upload them in `src/store.js` so teachers can see them
- Fees: "Pay" is a demo that moves no money; connect a payment gateway and verify payments on the server
