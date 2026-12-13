/** The 2-minute narrated setup video (served from /public). */
export default function HowToVideo() {
  return (
    <video
      controls
      playsInline
      preload="none"
      poster="/konfam-how-to-poster.jpg"
      style={{ width: '100%', borderRadius: 16, background: '#000', display: 'block' }}
    >
      <source src="/konfam-how-to.mp4" type="video/mp4" />
      Your browser can&rsquo;t play this video. <a href="/konfam-how-to.mp4">Download it</a>.
    </video>
  );
}
