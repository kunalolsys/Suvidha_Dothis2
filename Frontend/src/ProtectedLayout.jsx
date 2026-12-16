import React, { useState, useEffect } from "react";
import Sidebar from "./components/Sidebar";
import { Outlet } from "react-router-dom";
import Navbar from "./components/Navbar";

const NAV_LAYOUT_KEY = "app_nav_layout_mode"; // "left" | "top"

const ProtectedLayout = () => {
  const [navLayout, setNavLayout] = useState(() => {
    try {
      return localStorage.getItem(NAV_LAYOUT_KEY) || "left";
    } catch {
      return "left";
    }
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(NAV_LAYOUT_KEY, navLayout);
    } catch {
      // Ignore storage errors
    }
  }, [navLayout]);

  return (
    <Sidebar
      navLayout={navLayout}
      mobileMenuOpen={mobileMenuOpen}
      setMobileMenuOpen={setMobileMenuOpen}
      navbar={
        <Navbar
          navLayout={navLayout}
          onChangeNavLayout={setNavLayout}
          onToggleMobileMenu={() => setMobileMenuOpen((prev) => !prev)}
        />
      }
    >
      <Outlet />
    </Sidebar>
  );
};

export default ProtectedLayout;
