import { validateJournalInput } from "./privateInvestJournal";
import { validateReviewInput } from "./privateInvestReview";
export function buildReviewBackup(daily:Record<string,unknown>[],monthly:Record<string,unknown>[],exportedAt:string){
 const stamp=(value:unknown)=>{if(typeof value!=="string"||!Number.isFinite(Date.parse(value)))throw new Error("Invalid timestamp");return value;};
 return {format:"momonga-private-reviews",version:1,exportedAt:stamp(exportedAt),scope:"saved-daily-and-monthly-reviews",dailyEntries:daily.map(row=>({...validateJournalInput({date:row.date,version:row.version,title:row.title,body:row.body,next_action:row.next_action}),updated_at:stamp(row.updated_at)})),monthlyReviews:monthly.map(row=>({...validateReviewInput({month:row.month,version:row.version,notes:row.notes,snapshot:row.snapshot}),updated_at:stamp(row.updated_at)}))};
}
