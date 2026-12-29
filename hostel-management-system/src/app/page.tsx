import type { Metadata } from "next";
import Faqs from "@/components/landing/Faqs";
import Features from "@/components/landing/Features";
import FinalCta from "@/components/landing/FinalCta";
import Footer from "@/components/landing/Footer";
import Hero from "@/components/landing/Hero";
import HowItWorks from "@/components/landing/HowItWorks";
import LandingMotion from "@/components/landing/LandingMotion";
import Navbar from "@/components/landing/Navbar";
import Pricing from "@/components/landing/Pricing";

export const metadata: Metadata = {
  title: "Hostel Munshi — Rooms, residents, rent, and payments",
  description:
    "Hostel Munshi helps hostel owners track rooms and seats, manage residents, collect rent, and review payments from one admin dashboard.",
};

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-[#F8F9F6] text-[#10231F]">
      <Navbar />
      <LandingMotion>
        <main>
          <Hero />
          <Features />
          <HowItWorks />
          <Pricing />
          <Faqs />
          <FinalCta />
        </main>
        <Footer />
      </LandingMotion>
    </div>
  );
}
