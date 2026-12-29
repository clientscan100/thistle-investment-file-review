import { PageHeader } from '@/components/app/page-header'
import { HelpContents, type HelpTopic } from '@/components/help/help-contents'
import { HelpLink, HelpNote, HelpSection, HelpSteps, HelpTerms } from '@/components/help/help-section'
import { requireMember } from '@/lib/auth/session'

export const metadata = { title: 'Help' }

const TOPICS: HelpTopic[] = [
  { id: 'getting-started', title: 'Getting started' },
  { id: 'clients-projects-cases', title: 'Clients, projects and cases' },
  { id: 'documents', title: 'Uploading and reading documents' },
  { id: 'assessment', title: 'The assessment (IAAT)' },
  { id: 'company-and-team', title: 'Company, team and account' },
  { id: 'problems', title: 'If something goes wrong' },
]

export default async function HelpPage() {
  await requireMember()

  return (
    <>
      <PageHeader title="Help" description="How FileTrace works, in the order you will use it." />
      <div className="flex flex-col gap-8 px-6 py-6 lg:flex-row lg:gap-12 lg:px-10">
        <HelpContents topics={TOPICS} />
        <div className="flex min-w-0 max-w-3xl flex-1 flex-col gap-12 pb-12">
          <HelpSection id="getting-started" title="Getting started">
            <p>
              FileTrace reads the documents in a client&apos;s advice file and fills in the Investment Advice Assessment
              (IAAT) workbook. You check each answer, then download the finished Excel file.
            </p>
            <HelpSteps>
              <li>
                Go to <HelpLink href="/dashboard">Clients</HelpLink> and choose <strong>Add client</strong>.
              </li>
              <li>Optional: add a project inside the client to group related cases.</li>
              <li>Add a case. A case is one advice file, so give it a reference you will recognise.</li>
              <li>
                Upload the documents for that case, such as the Fact Find, the attitude to risk questionnaire and the
                suitability report.
              </li>
              <li>Wait until the case shows <strong>Read</strong>.</li>
              <li>
                Choose <strong>Generate the assessment</strong>, then <strong>Review the assessment</strong>.
              </li>
              <li>
                Choose <strong>Download Excel</strong>.
              </li>
            </HelpSteps>
            <HelpNote>
              FileTrace gives you a first draft, not a finished answer. Check every answer against its source before the
              sheet is used.
            </HelpNote>
          </HelpSection>

          <HelpSection id="clients-projects-cases" title="Clients, projects and cases">
            <HelpTerms
              items={[
                {
                  term: 'Client',
                  description: 'The company whose advice files you are checking. Everything else belongs to a client.',
                },
                {
                  term: 'Project',
                  description:
                    'An optional group of cases inside one client, to keep related files together. A case does not have to be in a project.',
                },
                {
                  term: 'Case',
                  description:
                    'One advice file. It holds the documents and the assessment for that file. The reference can be up to 50 characters.',
                },
              ]}
            />
            <p>
              The <HelpLink href="/dashboard/cases">Cases</HelpLink> page lists every case across all your clients. Search
              by case, client or project. Narrow the list by status (<strong>Reading</strong>,{' '}
              <strong>Needs a retry</strong>, <strong>Read</strong> or <strong>No documents</strong>) and, once you have
              projects, by project. The project filter also has <strong>No project</strong> for cases that are not in one.
              <strong> New case</strong> adds a case and asks which client it is for.
            </p>
            <p>
              To move a case into a project, or out of one, open the menu on its row on the client page and choose{' '}
              <strong>Move to project</strong>. Only owners and admins can delete a case.
            </p>
          </HelpSection>

          <HelpSection id="documents" title="Uploading and reading documents">
            <p>
              You can upload PDF, Word (.docx), image (PNG, JPG or WebP) and text (.txt) files. Each file can be up to
              25 MB and you can add up to 25 files at a time.
            </p>
            <p>
              FileTrace starts reading each file as soon as it is uploaded and a progress bar shows how far it has got.
              The case shows one of these:
            </p>
            <HelpTerms
              items={[
                { term: 'No documents', description: 'Nothing has been uploaded to the case yet.' },
                { term: 'Reading', description: 'At least one document is still being read.' },
                { term: 'Read', description: 'Every document has been read.' },
                {
                  term: 'Needs a retry',
                  description: 'A document could not be read, or stopped part-way. Open the case and choose Retry on it.',
                },
              ]}
            />
            <p>
              Open a document to see what FileTrace read from it. Under <strong>Needs checking</strong> it lists sections
              that don&apos;t match the file&apos;s own text, and tables, form fields and figures it read from images, where
              there is no typed text to compare them with. Headings, headers and footers read from images are shown but not
              counted. Pages that are only images are listed as <strong>Image-only pages</strong>
              and anything it could not read is listed under <strong>Could not be extracted</strong>. Use{' '}
              <strong>Read again</strong> to have a document read a second time.
            </p>
            <p>
              Clear file names help. When you review the assessment, each answer shows the name of the file it came from,
              so a name like &ldquo;Fact Find&rdquo; is easier to follow than a scanned reference number.
            </p>
          </HelpSection>

          <HelpSection id="assessment" title="The assessment (IAAT)">
            <p>
              When the documents have been read, choose <strong>Generate the assessment</strong> on the case page.
              FileTrace goes through the documents and fills in each section of the IAAT. Each answer has one of these
              results:
            </p>
            <HelpTerms
              items={[
                { term: 'Found', description: 'Taken directly from a document.' },
                {
                  term: 'Worked out',
                  description: 'Calculated by FileTrace from figures in the documents, for example by adding up itemised spending.',
                },
                {
                  term: 'Conflict',
                  description: 'The documents disagree. The preferred source is shown first and you choose which to use.',
                },
                { term: 'Not found', description: 'None of the documents contain it.' },
                {
                  term: 'Unreadable',
                  description: 'Something relevant was in a document that FileTrace could not read.',
                },
              ]}
            />
            <p>
              Choose <strong>Review the assessment</strong> to go through the answers. They are grouped so you can see what
              is left:
            </p>
            <HelpTerms
              items={[
                {
                  term: 'Needs your decision',
                  description: 'Conflicts, missing answers and anything with a warning. Each one needs you to choose or confirm.',
                },
                {
                  term: 'Ready to check',
                  description: 'Found in the documents with no warnings. Look at the source, then accept or change.',
                },
                { term: 'Checked', description: 'Answers you have accepted or changed.' },
                {
                  term: 'Not needed',
                  description: 'Left blank on purpose, for example because the advice is for one person or there is no mortgage.',
                },
              ]}
            />
            <p>
              Each answer shows the file and page it came from and you can open the original. In a section you can
              accept every answer that was found in one place with no warnings in one go. You are asked to confirm first
              and each answer can be undone.
            </p>
            <p>
              <strong>Download Excel</strong> gives you the filled-in IAAT workbook, including a Recommendation Summary
              tab. If any items still need review, both download buttons ask you to confirm before exporting the assessment as it currently stands.
            </p>
            <p>
              The firm name and FRN come from <HelpLink href="/dashboard/settings">Company settings</HelpLink>, so fill
              those in first. If a document shows something different, it appears as a conflict with your company&apos;s
              value first. An assessment generated before a change to FileTrace may ask you to generate it again.
            </p>
          </HelpSection>

          <HelpSection id="company-and-team" title="Company, team and account">
            <p>
              <HelpLink href="/dashboard/settings">Company settings</HelpLink> holds the details shared by everyone in
              your company, such as its name, FRN, address, phone and website. Owners and admins can change them. Only the
              owner can change Microsoft sign-in.
            </p>
            <p>
              On the <HelpLink href="/dashboard/team">Team</HelpLink> page, owners and admins can invite people. Only the
              owner can invite another admin.
            </p>
            <p>
              <HelpLink href="/dashboard/account">My account</HelpLink> has your profile, preferences and security
              settings. Changes there only affect you.
            </p>
          </HelpSection>

          <HelpSection id="problems" title="If something goes wrong">
            <HelpTerms
              items={[
                {
                  term: 'A document will not read',
                  description: 'Open the case and choose Retry on the document. If it fails again, try uploading a clearer copy.',
                },
                {
                  term: 'The assessment did not fill in',
                  description: 'Go back to the case and generate the assessment again.',
                },
                {
                  term: 'An answer looks wrong',
                  description: 'Open its source in the review and compare it with the original. You can change any answer.',
                },
                {
                  term: 'A button is missing',
                  description: 'Some actions are only for owners and admins, such as deleting a case or changing Company settings.',
                },
              ]}
            />
            <p>
              If you are still stuck, tell your company&apos;s owner or an admin. You can see who they are on the{' '}
              <HelpLink href="/dashboard/team">Team</HelpLink> page.
            </p>
          </HelpSection>
        </div>
      </div>
    </>
  )
}
