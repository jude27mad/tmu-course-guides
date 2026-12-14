import { ScrollTrigger } from 'gsap/dist/ScrollTrigger';

export default function DesignCredit() {
  return (
    <details data-design-credit onToggle={() => ScrollTrigger.refresh()}>
      <summary>Design credit</summary>
      <p>Original portfolio design and development by Evangelos Giatsidis.</p>
      <a href="https://giats.me" target="_blank" rel="noopener noreferrer">
        giats.me ↗
      </a>
    </details>
  );
}
