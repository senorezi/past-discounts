import Link from "next/link";
import styles from "./page.module.css";
import StoreLogo from "./StoreLogo";

/** A store's logo and name, in the discount history; the name leads to its page when there's an address. */
export default function StoreName({ id, name, href }: { id: string; name: string; href?: string }) {
  return (
    <span className={styles.withLogo}>
      <StoreLogo id={id} name={name} />
      {href ? (
        <Link href={href} className={styles.storeLink}>
          {name}
        </Link>
      ) : (
        name
      )}
    </span>
  );
}
