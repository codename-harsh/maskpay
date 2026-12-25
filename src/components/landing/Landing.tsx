import Link from "next/link";
import { ArrowDown, ArrowRight, Plus } from "lucide-react";
import { Footer } from "@/components/Brand";
import Header from "./Header";
import Film from "./Film";
import Play from "./Play";
import { codes } from "./codes";
import { copy, type Lang } from "./copy";
import "./landing.css";

export default function Landing({ lang }: { lang: Lang }) {
  const t = copy[lang];
  return (
    <div lang={lang} className="landing">
      <Header lang={lang} />
      <Play label={t.play} />
      <main>
        <Film codes={codes}>
          {t.stops.map((stop, i) => {
            const Title = i ? "h2" : "h1";
            const last = i === t.stops.length - 1;
            return (
              <section
                className={i === 1 || i === 3 ? "stop low" : "stop"}
                key={stop.title}
                id={i === 1 ? "how" : undefined}
              >
                <div className="stop-pin">
                  <div className="stop-text">
                    <Title>{stop.title}</Title>
                    <p>{stop.text}</p>
                    {(i === 0 || last) && (
                      <div className="actions">
                        <Link className="btn big" href="/dashboard">
                          {t.make} <ArrowRight aria-hidden />
                        </Link>
                        {i === 0 && (
                          <a className="text-link" href="#how">
                            {t.how} <ArrowDown aria-hidden />
                          </a>
                        )}
                      </div>
                    )}
                    {i === 0 && <p className="audience">{t.audience}</p>}
                  </div>
                </div>
              </section>
            );
          })}
        </Film>
        <section className="who wrap" id="who">
          <div className="who-head">
            <h2>{t.who.title}</h2>
            <p>{t.who.text}</p>
          </div>
          <table>
            <thead>
              <tr>
                {t.who.head.map((cell) => (
                  <th key={cell} scope="col">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.who.rows.map(([person, sees, hidden]) => (
                <tr key={person}>
                  <th scope="row">{person}</th>
                  <td data-label={t.who.head[1]}>{sees}</td>
                  <td data-label={t.who.head[2]}>
                    <span className="cover">{hidden}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="faq wrap" id="faq">
          <h2>{t.faq.title}</h2>
          <div>
            {t.faq.items.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <Plus aria-hidden />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="end wrap">
          <h2>{t.end}</h2>
          <Link className="btn big" href="/dashboard">
            {t.make} <ArrowRight aria-hidden />
          </Link>
        </section>
      </main>
      <Footer />
    </div>
  );
}
