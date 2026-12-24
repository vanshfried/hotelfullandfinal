import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { roomsApi, authApi } from "../services/api";
import styles from "./styles/HomePage.module.css";

const roomImages = {
  standard: "/images/standard.jpg",
  deluxe: "/images/deluxe.jpg",
  triple: "/images/triple.jpg",
  family: "/images/family-suite.jpg",
  default: "/images/room-default.jpg",
};

const getRoomImage = (room) => {
  const name = room.name.toLowerCase();

  if (name.includes("family")) {
    return roomImages.family;
  }

  if (room.maxOccupancy === 3) {
    return roomImages.triple;
  }

  if (name.includes("deluxe")) {
    return roomImages.deluxe;
  }

  if (name.includes("standard")) {
    return roomImages.standard;
  }

  return roomImages.default;
};

function getCustomer() {
  try {
    return JSON.parse(localStorage.getItem("gsx_customer") || "null");
  } catch {
    return null;
  }
}

function HomePage() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const customer = getCustomer();

  const fetchRooms = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await roomsApi.getRooms();

      if (!response.success) {
        throw new Error(response.message || "Unable to load rooms.");
      }

      setRooms(response.data || []);
    } catch (err) {
      setError(err.message || "Unable to load rooms.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRooms();
  }, []);

  const formatPrice = (price) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Number(price));

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      localStorage.removeItem("gsx_token");
      localStorage.removeItem("gsx_customer");
      window.location.reload();
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link to="/" className={styles.logo}>
          Patnitop Hills<span>.</span>
        </Link>

        <nav className={styles.navRight}>
          <a href="#rooms">Rooms</a>
          <a href="#about">Our place</a>
          {customer ? (
            <div className={styles.accountArea}>
              <Link to="/my-bookings" className={styles.welcome}>
                My Bookings
              </Link>

              <button onClick={handleLogout} className={styles.loginButton}>
                Logout
              </button>
            </div>
          ) : (
            <Link to="/auth" className={styles.loginButton}>
              Sign in
            </Link>
          )}
        </nav>
      </header>

      <section
        className={styles.hero}
        style={{ backgroundImage: "url('/images/hero.jpg')" }}
      >
        <div className={styles.heroOverlay} />

        <div className={styles.heroContent}>
          <span className={styles.eyebrow}>
            A LITTLE CLOSER TO THE MOUNTAINS
          </span>

          <h1>
            Slow down.
            <br />
            Stay awhile.
          </h1>

          <p>
            A comfortable mountain-side stay, warm hospitality and the simple
            pleasure of feeling at home, wherever the road takes you.
          </p>

          <a href="#rooms" className={styles.exploreButton}>
            Explore our rooms <span>↗</span>
          </a>

          <div className={styles.heroNote}>
            <span>✳</span> Thoughtful stays · Warm hospitality · Mountain air
          </div>
        </div>

        <div className={styles.heroCaption}>A place to pause and breathe</div>
      </section>

      <section className={styles.intro} id="about">
        <div className={styles.introText}>
          <span className={styles.eyebrow}>WELCOME TO PATNITOP HILLS</span>
          <h2>
            The warmth of a home.
            <br />
            The calm of the hills.
          </h2>
          <p>
            Come as you are. Whether you are travelling with family, friends or
            taking a little time for yourself, we want your stay to feel easy,
            restful and genuinely welcoming.
          </p>
          <p>
            Settle in, take in the surroundings and enjoy the little things that
            make a stay memorable.
          </p>
        </div>

        <div className={styles.aboutImage}>
          <img
            src="/images/about.jpg"
            alt="The homestay and its surroundings"
          />
          <span>YOUR HOME IN THE HILLS</span>
        </div>
      </section>

      <section id="rooms" className={styles.roomsSection}>
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>FIND YOUR SPACE</span>
            <h2>A room for every kind of stay.</h2>
            <p>
              Browse our room options and choose what works best for your trip.
            </p>
          </div>
          <span className={styles.sectionSideNote}>COMFORT, MADE SIMPLE</span>
        </div>

        {loading && <div className={styles.message}>Finding your room...</div>}

        {error && (
          <div className={styles.error}>
            <p>{error}</p>
            <button onClick={fetchRooms}>Try again</button>
          </div>
        )}

        {!loading && !error && rooms.length === 0 && (
          <div className={styles.message}>
            No rooms are currently available to display.
          </div>
        )}

        {!loading && !error && rooms.length > 0 && (
          <div className={styles.roomGrid}>
            {rooms.map((room) => (
              <article key={room.id} className={styles.roomCard}>
                <div className={styles.roomImagePlaceholder}>
                  <img
                    src={getRoomImage(room)}
                    alt={`${room.name} at  Patnitop Hills`}
                    loading="lazy"
                    onError={(event) => {
                      if (
                        !event.currentTarget.src.endsWith("room-default.jpg")
                      ) {
                        event.currentTarget.src = roomImages.default;
                      }
                    }}
                  />
                  <span className={styles.imageLabel}>PATNITOP HILLS</span>
                </div>

                <div className={styles.roomDetails}>
                  <div className={styles.roomTitle}>
                    <h3>{room.name}</h3>
                    <span className={styles.capacity}>
                      Up to {room.maxOccupancy} guests
                    </span>
                  </div>

                  <p className={styles.description}>{room.description}</p>

                  <div className={styles.roomInfo}>
                    <span>
                      <strong>{room.totalRooms}</strong> in the property
                    </span>
                    <span>
                      <strong>{room.maxOccupancy}</strong> guests maximum
                    </span>
                  </div>

                  <div className={styles.cardFooter}>
                    <div>
                      <strong className={styles.price}>
                        {formatPrice(room.pricePerNight)}
                      </strong>
                      <span className={styles.perNight}> / night</span>
                    </div>

                    <Link
                      to={`/booking?roomTypeId=${room.id}`}
                      className={styles.bookButton}
                    >
                      Reserve room <span>↗</span>
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className={styles.bottomBanner}>
        <div>
          <span className={styles.eyebrow}>YOUR NEXT GETAWAY STARTS HERE</span>
          <h2>Make some room for a little rest.</h2>
          <p>Choose your dates, find your room and leave the rest to us.</p>
        </div>

        <a href="#rooms" className={styles.exploreButton}>
          Find your room <span>↗</span>
        </a>
      </section>

      <footer className={styles.footer}>
        <div>
          <Link to="/" className={styles.footerLogo}>
            Patnitop Hills<span>.</span>
          </Link>
          <p>A comfortable place to call home during your travels.</p>

          <a href="tel:+917006165520" className={styles.footerPhone}>
            <span>☎</span> +91 70061 65520
          </a>
        </div>

        <div className={styles.footerRight}>
          <span>© {new Date().getFullYear()} Patnitop Hills</span>
          <a href="#about">About</a>
          <a href="#rooms">Rooms</a>
        </div>
      </footer>
    </main>
  );
}

export default HomePage;
