// Light snow while Christmas is announced. Decoration only: hidden from screen readers, never
// blocks a tap, stops by itself after a while and is off for people who ask for less motion.

const FLAKES = 28;

// One arm of each flake, pointing up from the centre (12,12). It is repeated six times.
const ARMS = [
  "M12 12V2M12 5L9.5 2.8M12 5l2.5-2.2M12 8.5L9 6M12 8.5L15 6", // branched
  "M12 12V2.5M9.8 4L12 6.2 14.2 4", // arrow tips
  "M12 12V3M12 6.5l-3-1M12 6.5l3-1M12 2.6v.1", // short twigs
];

export default function Snowfall() {
  return (
    <div className="snowfall" aria-hidden="true">
      {Array.from({ length: FLAKES }, (_, index) => {
        // Spread by index, so the server and the browser draw the same snow.
        const size = 12 + (index % 4) * 4;
        const duration = 8 + (index % 5);
        return (
          <span
            key={index}
            style={{
              left: `${(index * 37) % 100}%`,
              animationDuration: `${duration}s`,
              animationDelay: `${((index * 7) % 60) / 10}s`,
            }}
          >
            <svg
              viewBox="0 0 24 24"
              width={size}
              height={size}
              style={{ animationDuration: `${duration}s`, animationDirection: index % 2 ? "reverse" : "normal" }}
            >
              {[0, 60, 120, 180, 240, 300].map((angle) => (
                <path key={angle} d={ARMS[index % ARMS.length]} transform={`rotate(${angle} 12 12)`} />
              ))}
            </svg>
          </span>
        );
      })}
    </div>
  );
}
