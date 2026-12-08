/** The four steps, on the front door and on /about. */
const STEPS = [
  { img: "/crew/flag.png", title: "Start a plan", body: "Tell Dibby what, when and where. Not sure where? Say what you're after and Dibby finds three real spots to vote on." },
  { img: "/crew/confetti.png", title: "Drop it in the chat", body: "One link in WhatsApp or wherever. Your mates just tap it. No app, no sign-up." },
  { img: "/crew/trophy.png", title: "See who's in", body: "Your mates tap in or out. Can't pick a day or a spot? Everyone going votes, and the top pick wins." },
  { img: "/crew/coin.png", title: "Square up after", body: "One person pays, it's split for you, and everyone gets their PayID to pay them back. Or, if you're all in, spin the wheel and one person shouts." },
];

export function HowItWorks() {
  return (
    <section className="section" aria-labelledby="how-h">
      <h2 id="how-h" className="title-h5">
        How it works
      </h2>
      <ol className="landing__steps">
        {STEPS.map((s, i) => (
          <li key={s.title} className="db-card landing__step">
            <img src={s.img} alt="" width={512} height={512} loading="lazy" />
            <div>
              <span className="subheading-xs muted">Step {i + 1}</span>
              <h3 className="label-lg">{s.title}</h3>
              <p className="paragraph-sm muted">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Dibby never touches the money. */
export function MoneyPromise() {
  return (
    <p className="db-card landing__promise">
      <i className="ri-shield-check-line db-icon" aria-hidden="true" />
      <span className="paragraph-sm">
        <strong>No money goes through Dibby.</strong> Only you and whoever paid see your share. Everyone else just sees &ldquo;4 of 6 settled&rdquo;.
      </span>
    </p>
  );
}
