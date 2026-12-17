import Link from 'next/link';
import type { Consent } from '@/lib/analytics';
import type { Messages } from '@/lib/i18n';

interface Props {
  t: Messages;
  onChoose: (choice: Consent) => void;
}

/** Does not block the page: ignoring it is the same as "no" for storage purposes. */
export function ConsentBanner({ t, onChoose }: Props) {
  return (
    <aside className="consent" aria-label={t.countingSettings}>
      <p>
        {t.countingText} <Link href="/privacy">{t.privacyLink}</Link>
      </p>
      {(['yes', 'no'] as const).map((choice) => (
        <button
          key={choice}
          type="button"
          className="ghost"
          onClick={() => {
            onChoose(choice);
          }}
        >
          {choice === 'yes' ? t.countingYes : t.countingNo}
        </button>
      ))}
    </aside>
  );
}
