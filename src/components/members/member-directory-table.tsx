import Link from "next/link";
import { MemberAvatar } from "@/components/members/member-avatar";

type MemberRow = { userId: string; displayName: string; program: string | null; graduationYear: number | null; bio: string | null; jobTitle?: string | null; company?: string | null; location?: string | null; skills?: string | null; mentorship?: string | null; hasAvatar: boolean; avatarVersion: string };

const VISIBLE_SKILLS = 2;

/** At most two tags, then "+N" so rows keep one line of tags. */
function SkillTags({ skills }: { skills: string }) {
  const unique = Array.from(new Set(skills.split(/[,;\n]/).map(skill => skill.trim()).filter(Boolean)));
  const rest = unique.slice(VISIBLE_SKILLS);
  return <div className="ims-skill-tags" aria-label="Skills">
    {unique.slice(0, VISIBLE_SKILLS).map(skill => <span key={skill}>{skill}</span>)}
    {rest.length > 0 && <span className="ims-skill-more" title={rest.join(", ")}>+{rest.length}<span className="sr-only"> more: {rest.join(", ")}</span></span>}
  </div>;
}

export function MemberDirectoryTable({ members, showAvatars = true }: { members: MemberRow[]; showAvatars?: boolean }) {
  if (!members.length) return <div className="ims-empty">No active members match this view.</div>;
  // One semantic table and one avatar per member. The name is the link to the profile.
  // In a narrow container CSS turns each row into a compact list item (avatar, name, meta, tags).
  return (
    <div className="ims-table-wrap" role="region" aria-label="Alumni directory" tabIndex={0}>
      <table className="ims-directory-table" role="table">
        <caption className="sr-only">Active alumni</caption>
        <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Alumni</th><th scope="col" role="columnheader">Program</th><th scope="col" role="columnheader">Class</th><th scope="col" role="columnheader">Expertise / about</th></tr></thead>
        <tbody role="rowgroup">{members.map(member => {
          const meta = [member.program, member.graduationYear].filter(Boolean).join(" · ");
          return <tr key={member.userId} role="row">
            <td role="cell" className="ims-dir-person"><div className="ims-person"><MemberAvatar userId={member.userId} displayName={member.displayName} hasAvatar={showAvatars && member.hasAvatar} version={member.avatarVersion} size="sm"/><div className="min-w-0"><Link href={`/members/${encodeURIComponent(member.userId)}`} prefetch={false} className="ims-person-name">{member.displayName}</Link>{(member.jobTitle || member.company || member.location) && <span className="ims-professional-subtitle">{[member.jobTitle, member.company, member.location].filter(Boolean).join(" · ")}</span>}{meta && <span className="ims-dir-meta" aria-hidden="true">{meta}</span>}</div></div></td>
            <td role="cell" className="ims-dir-program"><span>{member.program || "—"}</span></td>
            <td role="cell" className="ims-dir-class tabular-nums"><span>{member.graduationYear ?? "—"}</span></td>
            <td role="cell" className="ims-dir-about">{member.skills ? <SkillTags skills={member.skills}/> : <span className="ims-dir-bio">{member.bio || "—"}</span>}{member.mentorship === "open" && <span className="ims-mentor-label">Open to mentor</span>}{member.mentorship === "seeking" && <span className="ims-mentor-label">Seeking mentor</span>}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  );
}
