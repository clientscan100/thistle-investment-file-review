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
                Choose <strong>Generate the assessment</strong>. Check the type of each document and leave out any you do
                not want used, then choose <strong>Generate the assessment</strong> again to start. This takes a few
                minutes.
              </li>
              <li>
                Choose <strong>Review the assessment</strong> and check each answer against its source.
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
              by case, client or project. <strong>New case</strong> adds a case and asks which client it is for. Click a
              column heading to sort the list.
            </p>
            <p>There are two rows of filters, and you can use one from each together:</p>
            <HelpTerms
              items={[
                {
                  term: 'Documents read',
                  description: (
                    <>
                      <strong>Reading</strong>, <strong>Needs a retry</strong>, <strong>Read</strong> or{' '}
                      <strong>No documents</strong>. Only the ones that apply to at least one case are shown.
                    </>
                  ),
                },
                {
                  term: 'Assessment',
                  description: (
                    <>
                      <strong>Not generated</strong>, <strong>Generating</strong>, <strong>Did not finish</strong> or{' '}
                      <strong>Ready to review</strong>. Use <strong>Ready to review</strong> to find the cases waiting for
                      you.
                    </>
                  ),
                },
                {
                  term: 'Project',
                  description:
                    'Shown once you have projects. Choose one project, or No project for cases that are not in one.',
                },
              ]}
            />
            <p>The number on each filter is how many cases you would see if you chose it.</p>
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
              Each document in the list has its own status: <strong>Queued</strong>, <strong>Reading</strong>,{' '}
              <strong>Read</strong> or <strong>Failed</strong>. Documents that need attention are listed first, with a
              note such as &ldquo;don&apos;t match&rdquo; or &ldquo;read from images&rdquo; showing how many sections to
              check. While anything is being read or generated, the <strong>Cases</strong> item in the side menu shows a
              spinner. Hover over it to see which cases are running.
            </p>
            <p>
              Open a document to see what FileTrace read from it. Under <strong>Needs checking</strong> it lists sections
              that don&apos;t match the file&apos;s own text, and tables, form fields and figures it read from images, where
              there is no typed text to compare them with. Headings, headers and footers read from images are shown but not
              counted. Pages that are only images are listed as <strong>Image-only pages</strong>
              and anything it could not read is listed under <strong>Could not be extracted</strong>. Use{' '}
              <strong>Read again</strong> to have a document read a second time.
            </p>
            <p>
              Compare a section with the original, then mark it as checked. You can mark every section in the list as
              checked in one go, and you will be asked to confirm first. Use the filters above the list to switch between{' '}
              <strong>Needs checking</strong>, <strong>Checked</strong> and <strong>All</strong>.
            </p>
            <p>
              <strong>Open file</strong> and <strong>View page</strong> show the original file in a window on top of the
              report. The window does not dim the page behind it, so you can keep reading and scrolling the report while it
              is open. Drag its title bar to move it, drag its bottom-right corner to resize it, and double-click the
              title bar to put it back in the middle. To move it with the keyboard, focus the grip button and use the
              arrow keys. <strong>Download</strong> in the window saves a copy.
            </p>
            <p>
              Clear file names help. When you review the assessment, each answer shows the name of the file it came from,
              so a name like &ldquo;Fact Find&rdquo; is easier to follow than a scanned reference number.
            </p>
          </HelpSection>

          <HelpSection id="assessment" title="The assessment (IAAT)">
            <p>
              When the documents have been read, choose <strong>Generate the assessment</strong> on the case page. The
              first screen is <strong>Check the documents</strong>. Set the type of each document, because the type
              decides which one is trusted first when they disagree, and untick any old versions or documents you do not
              want used. Choose <strong>Generate the assessment</strong> to start. FileTrace then goes through the
              documents and fills in each section of the IAAT. Each answer has one of these results:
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
              Choose <strong>Review the assessment</strong> to go through the answers. A progress bar at the top shows how
              many are checked. The buttons under it filter the list, and each one shows how many answers it holds:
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
                  term: 'All answers',
                  description: 'Needs your decision, ready to check and checked added together.',
                },
                {
                  term: 'Not needed',
                  description: 'Left blank on purpose, for example because the advice is for one person or there is no mortgage.',
                },
              ]}
            />
            <p>
              Click an answer to see the page it came from. The page appears next to the answers, or in a window on a
              small screen, with the words FileTrace used highlighted. If the words are on the page but cannot be
              highlighted, it is usually a scan or a table. Choose <strong>Open document</strong> to see the whole
              file.
            </p>
            <p>
              To move around a long list, use <strong>Go to</strong> to jump to a section, or{' '}
              <strong>Go to answer</strong> to jump straight to one answer by name.
            </p>
            <p>For each answer you can:</p>
            <HelpTerms
              items={[
                { term: 'Accept', description: 'Agree with the answer as it stands.' },
                { term: 'Use this', description: 'When the documents disagree, pick the value you want instead of the one FileTrace preferred.' },
                { term: 'Change', description: 'Choose another option or type your own answer.' },
                { term: 'Leave blank', description: 'Use this when the answer should be empty.' },
                { term: 'Undo', description: 'Take back a decision you have made.' },
              ]}
            />
            <p>
              Once you decide, the next answer that still needs looking at is selected for you. In a section you can
              accept every answer that was found in one place with no warnings in one go. You are asked to confirm first
              and each answer can be undone. Each checked answer shows who accepted or changed it, and when.
            </p>
            <p>
              <strong>Download Excel</strong>, on the case page and on the assessment page, gives you the filled-in IAAT
              workbook, including a Recommendation Summary tab. If any items still need review, you are asked to confirm
              before it downloads. Choose <strong>Keep reviewing</strong> to go back, or <strong>Download anyway</strong>{' '}
              to export the assessment as it currently stands.
            </p>
            <p>
              If you add, remove or re-read documents after the assessment was generated, a notice on the assessment page
              says it is out of date. Choose <strong>Generate again</strong> to read the documents again and start the
              review again. Answers you have already checked are cleared, so do this before you start checking where you
              can.
            </p>
            <p>
              The firm name and FRN are the firm whose advice is being reviewed, so they are read from the documents,
              not from your own company. An assessment generated before a change to FileTrace may ask you to generate it
              again.
            </p>
          </HelpSection>

          <HelpSection id="company-and-team" title="Company, team and account">
            <p>
              <HelpLink href="/dashboard/settings">Company settings</HelpLink> holds the details shared by everyone in
              your company, such as its name, FRN, address, phone and website. Owners and admins can change them. Only the
              owner can change Microsoft sign-in.
            </p>
            <p>
              On the <HelpLink href="/dashboard/team">Team</HelpLink> page, owners and admins can invite people as a{' '}
              <strong>Member</strong> (clients and documents) or an <strong>Admin</strong> (also manages the team). Only
              the owner can invite another admin. FileTrace gives you a link to send to them. It works once and expires in
              14 days, and they need to sign in with the email address you invited. Pending invites can be revoked. You can
              also change a member&apos;s role or remove them from the same page.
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
                  description: 'The case shows Did not finish. Open it and choose Try generating again.',
                },
                {
                  term: 'A page will not highlight',
                  description: 'The words are on the page but cannot be marked, usually because it is a scan or a table. Open the document to find them.',
                },
                {
                  term: 'The assessment is out of date',
                  description: 'Documents changed after it was generated. Choose Generate again. Answers you have checked are cleared.',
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
