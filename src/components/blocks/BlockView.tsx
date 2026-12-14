import Markdown from "react-markdown";
import { ExternalLink, Ticket } from "lucide-react";
import type { Block } from "@/lib/types";
import { embedFor } from "@/lib/client";

const md = (text: string) => (
  <Markdown
    components={{
      a: ({ href, children }) => (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      ),
      img: () => null,
    }}
  >
    {text}
  </Markdown>
);

function couponTitle(t: string | null) {
  const v = (t || "una sorpresa").trim();
  if (/^vale\b/i.test(v)) return v;
  return `Vale por ${v.charAt(0).toLowerCase()}${v.slice(1)}`;
}

function Embed({ src, kind, title }: { src: string; kind: string; title: string }) {
  return (
    <div className={`embed embed--${kind}`}>
      <iframe
        src={src}
        title={title}
        loading="lazy"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

export function BlockView({ block }: { block: Block }) {
  const { type, title, body, url, caption, media } = block;

  switch (type) {
    case "text":
      return (
        <section className="blk blk--text">
          {title && <h3>{title}</h3>}
          {body && <div className="prose">{md(body)}</div>}
        </section>
      );

    case "image":
      if (!media) return null;
      return (
        <figure className="blk blk--image">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={media.url} alt={caption || title || "Una foto para ti"} loading="lazy" />
          {(caption || title) && <figcaption>{caption || title}</figcaption>}
        </figure>
      );

    case "video": {
      const embed = embedFor(url);
      if (!media && !embed && !url) return null;
      return (
        <figure className="blk blk--video">
          {title && <h3>{title}</h3>}
          {media ? (
            <video src={media.url} controls playsInline preload="metadata" />
          ) : embed ? (
            <Embed src={embed.src} kind={embed.kind} title={title || "Vídeo"} />
          ) : (
            <video src={url!} controls playsInline preload="metadata" />
          )}
          {caption && <figcaption>{caption}</figcaption>}
        </figure>
      );
    }

    case "audio": {
      const embed = embedFor(url);
      if (!media && !embed && !url) return null;
      return (
        <figure className="blk blk--audio">
          {title && <h3>{title}</h3>}
          {media ? (
            <audio src={media.url} controls preload="metadata" />
          ) : embed ? (
            <Embed src={embed.src} kind={embed.kind} title={title || "Canción"} />
          ) : (
            <audio src={url!} controls preload="metadata" />
          )}
          {caption && <figcaption>{caption}</figcaption>}
        </figure>
      );
    }

    case "link": {
      if (!url) return null;
      let host = "";
      try {
        host = new URL(url).hostname.replace(/^www\./, "");
      } catch {}
      return (
        <a className="blk blk--link" href={url} target="_blank" rel="noopener noreferrer">
          <span className="blk--link__text">
            <strong>{title || host}</strong>
            {body && <span>{body}</span>}
            <small>{host}</small>
          </span>
          <ExternalLink aria-hidden="true" size={20} strokeWidth={1.75} />
        </a>
      );
    }

    case "quote":
      if (!body) return null;
      return (
        <figure className="blk blk--quote">
          <blockquote>{body}</blockquote>
          {caption && <figcaption>{caption}</figcaption>}
        </figure>
      );

    case "coupon":
      return (
        <section className="blk blk--coupon">
          <Ticket aria-hidden="true" size={24} strokeWidth={1.5} />
          <h3>{couponTitle(title)}</h3>
          {body && <div className="prose">{md(body)}</div>}
          {caption && <p className="blk--coupon__terms">{caption}</p>}
        </section>
      );
  }
  return null;
}
