import { useApi } from "@/services/ServicesContext";
import type { HandoverRole } from "@/services/api/handoverToken";
import s from "./hwpxDownloadButton.module.css";

interface Props {
  handoverId: string;
  role: HandoverRole;
  /** 전임자가 아직 승인하지 않은 경우 true → "초안" 안내 표시 */
  isDraft?: boolean;
  /** 후임자 화면에서 승인 전이면 false → 버튼 자체를 숨긴다 */
  visible?: boolean;
}

/**
 * 한글(HWPX) 내려받기 버튼. `<a href download>`로 바로 내려받는다.
 * 전임자 인수인계서·승인 화면·후임자 화면(승인 뒤)에 삽입한다.
 */
export function HwpxDownloadButton({ handoverId, role, isDraft = false, visible = true }: Props) {
  const api = useApi();

  if (!visible) return null;

  return (
    <div className={s.wrap}>
      <a
        className={s.btn}
        href={api.handoverExportUrl(handoverId, role)}
        download
      >
        한글로 내려받기
      </a>
      {isDraft && (
        <p className={s.draftNote}>승인 전이라 초안으로 내려받아요</p>
      )}
      <p className={s.hint}>안 열리면 잠시 뒤 다시 눌러 주세요</p>
    </div>
  );
}
