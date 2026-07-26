import { BrowserRouter, Routes, Route } from "react-router-dom";

import AppLayout from "./layouts/AppLayout";

import Hub from "./pages/Hub/Hub";
import Capture from "./pages/Capture/Capture";
import Vault from "./pages/Vault/Vault";
import Coach from "./pages/Coach/Coach";
import Arena from "./pages/Arena/Arena";
import Journey from "./pages/Journey/Journey";

import Login from "./pages/Login/Login";
import Signup from "./pages/Signup/Signup";

function App() {
  return (
    <BrowserRouter>

      <Routes>

        <Route path="/login" element={<Login />} />

        <Route path="/signup" element={<Signup />} />

        <Route element={<AppLayout />}>

          <Route path="/" element={<Hub />} />

          <Route path="/capture" element={<Capture />} />

          <Route path="/vault" element={<Vault />} />

          <Route path="/coach" element={<Coach />} />

          <Route path="/arena" element={<Arena />} />

          <Route path="/journey" element={<Journey />} />

        </Route>

      </Routes>

    </BrowserRouter>
  );
}

export default App;