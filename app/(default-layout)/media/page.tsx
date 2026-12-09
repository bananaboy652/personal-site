"use client";

import Hero from "./components/Hero";
import ContentBreaker from "../components/ContentBreaker";
import Footer from "../components/Footer";
import YouTubeChannels from "./components/YouTubeChannels";
import { MousePositionProvider } from "../components/MousePositionContext";
import BookInfo from './components/BookInfo';

const isbns = [
    '9781035022724',  // Unstressable
    '9781473695993',  // Brief answers to big questions
    '9780735211292',  // Atomic Habits
    '9780593715833',
    '9780345391827',  // Life the universe and everything
    '9780345391810',  // The restaurant at the end of the universe
    '9781529046137',  // The hitchhikers guide to the galaxy
    '9781408865255',  // Paper Towns
    '9781101911594',  // To be a machine
    '9780399576447',  // The world in a grain
    '9781783962433',  // Prisoners of Geography
    '9781982172008',  // Chip war
    '9781501144325',  // Why we sleep
    '9781541701366',  // The Dictator's Handbook
  ];

export default function Media() {
  return (
    <MousePositionProvider>
      <main>
        <Hero />
        <ContentBreaker title="YouTube" subheading="These days 20 minutes is all you need to know more about a topic than 90% of the population" />
        <YouTubeChannels />
        <ContentBreaker title="Books" subheading="I should definitely read more..." />
        <BookInfo isbns={isbns} /> {/* Example ISBN */}
        <Footer />
      </main>
    </MousePositionProvider>
  );
}
