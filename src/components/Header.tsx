import { ScrollText, Swords } from 'lucide-react';
import escudoImg from '../assets/images/escudo_guardia_hispana_1795819159531.jpg';
import type { AppTab } from '../types';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
}

export function Header({ activeTab, onTabChange }: HeaderProps) {
  const isHistory = activeTab === 'historial';

  return (
    <header className="sticky top-0 z-40 border-b border-[#262038] bg-[#0c0a12]/90 backdrop-blur-md">
      <div className="mx-auto flex h-[100px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="-mt-[35px] -mr-[90px] -ml-[14px] flex h-[56px] w-[274.05px] min-w-0 items-center gap-3 pr-0 pl-[7px]">
          <img
            src={escudoImg}
            alt="Escudo Guardia Hispana 25"
            referrerPolicy="no-referrer"
            className="h-[55px] w-[55px] shrink-0 rounded-md border border-[#3a2f56] object-cover"
          />
          <div className="flex min-w-0 w-[250px] flex-col justify-center">
            <span className="truncate font-display text-[18px] leading-tight font-bold tracking-wider text-[#f4f1f8]">
              GUARDIA HISPANA
            </span>
            <span className="truncate text-xs leading-tight font-medium tracking-wide text-[#e5b84b]">
              Con fuerza y fe!
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onTabChange(isHistory ? 'sala' : 'historial')}
          className="-mb-[67px] inline-flex h-[24px] w-[133.95px] shrink-0 items-center gap-2 rounded-lg bg-[#8b5cf6] py-2 pr-3.5 pl-[22px] text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#7c3aed] sm:pr-4 sm:text-sm"
        >
          {isHistory ? (
            <>
              <Swords className="-ml-[14px] h-4 w-4 shrink-0" />
              <span>Sala de Guerra</span>
            </>
          ) : (
            <>
              <ScrollText className="-ml-[14px] h-4 w-4 shrink-0" />
              <span>Historial</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
