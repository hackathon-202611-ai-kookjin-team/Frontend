import { useEffect, useState } from "react";
import s from "./nvToast.module.css";

let _show: ((msg: string) => void) | null = null;

/** 하단 알림을 띄운다. `NvToastHost`가 마운트된 뒤에 호출한다. */
export function showToast(message: string) {
  _show?.(message);
}

/** 앱 루트 근처에 한 번만 마운트한다. */
export function NvToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    _show = (m) => {
      setMsg(m);
      setVisible(true);
      setTimeout(() => setVisible(false), 3000);
    };
    return () => { _show = null; };
  }, []);

  if (!msg) return null;

  return (
    <div className={`${s.toast} ${visible ? s.on : ""}`} role="status" aria-live="polite">
      {msg}
    </div>
  );
}
