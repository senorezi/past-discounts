import Image from "next/image";
import { initial, logoSrc } from "@/lib/logos";
import styles from "./page.module.css";

/** A store's logo, or its first letter. Always beside the store's name, so it's hidden from screen readers. */
export default function StoreLogo({ id, name, size = 20 }: { id: string; name: string; size?: number }) {
  const src = logoSrc(id);
  return src ? (
    // Already small (96px, about 1.5 KB), so it's served as it is.
    <Image className={styles.logo} src={src} alt="" width={size} height={size} unoptimized />
  ) : (
    <span className={styles.logo} style={{ width: size, height: size, fontSize: size * 0.55 }} aria-hidden="true">
      {initial(name)}
    </span>
  );
}
