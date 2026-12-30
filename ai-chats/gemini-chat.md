# Gemini Conversation – FileSure Company Search Project

**Manas:** I've shared the FileSure assignment PDF. First, go through the complete requirements and explain what exactly we need to build. I want to understand the project properly before starting.

**Gemini:** I went through the assignment. We need to build a company search application that can search through 600 Indian company records. It should support partial names, spelling mistakes, previous company names and company registration numbers. We also need filters, a clean interface, testing, deployment and documentation.

**Manas:** Okay. Let's build it step by step. I don't want to just copy code without understanding what we're doing. Also, keep the implementation simple because this is a relatively small dataset.

**Gemini:** That makes sense. Since we only have 600 records, we can build this using plain HTML, CSS and JavaScript without introducing a backend or unnecessary frameworks. We can load the CSV file directly in the browser and perform the search locally.

**Manas:** Let's start with the search functionality. It should not behave like a basic search bar. If someone makes a spelling mistake or searches using an old company name, it should still find the correct company.

**Gemini:** We can implement normalisation, partial matching and fuzzy matching. We can also use Damerau-Levenshtein distance to handle common typing mistakes, including adjacent character swaps.

**Manas:** What about Pvt Ltd and Private Limited? Users might search using either format. The results should be consistent.

**Gemini:** We can normalise these suffixes during matching so that Pvt and Private, as well as Ltd and Limited, are treated equivalently. However, we should still preserve the original company name in the displayed results.

**Manas:** Good. Also, there are companies with exactly the same names. We shouldn't show just one result because that could confuse someone trying to identify the correct legal entity.

**Gemini:** Agreed. We should return all matching companies and show their state, incorporation date, status, paid-up capital and company registration number. We can also add a shared-name warning.

**Manas:** Now let's work on the interface. I want it to look professional, not like a basic college project. Make the information easy to scan.

**Gemini:** We can use a clean search layout with company cards, status indicators, highlighted matching text, state and status filters, and a responsive design for mobile screens.

**Manas:** Give me the complete code for the files. I prefer getting the full code instead of being told to replace individual lines because it becomes difficult to track changes.

**Gemini:** Sure. I'll provide complete versions of the required files, including the search logic, interface and tests.

**Manas:** I've started testing the application. One thing I noticed is that some results aren't appearing in the order I expected. For example, when I search for Manthan Logo, an Amalgamated company appears above an Active company. Can we improve the ranking?

**Gemini:** Yes. We can introduce a status-based tie-breaker so that when two results have the same relevance score, Active companies appear before Amalgamated, Under Liquidation and Strike Off companies.

**Manas:** That sounds more useful from the perspective of someone searching for a company for professional purposes. But I want to make sure we don't compromise the actual relevance of the search.

**Gemini:** Correct. The status preference should only apply when relevance scores are tied. An exact name match should still rank above a weaker fuzzy match.

**Manas:** I ran the tests and got 15 passed and 1 failed. The test related to Pvt and Ltd is failing. Here's the terminal output. What exactly is happening?

**Gemini:** The new tie-breaker has changed the ordering of companies with the same name. The earlier test was relying on a particular company being first because of its position in the CSV file. We should inspect the actual company records before changing the test.

**Manas:** I'll check the dataset using grep and share the output.

**Manas:** Here are the Chandika Textiles records. There are multiple companies with the same name, including two Active companies and one Strike Off company.

**Gemini:** That's the issue. Previously, the Strike Off company appeared first because it happened to be earlier in the CSV file. The new status-based tie-breaker correctly moves the Active companies above it. The test needs to check that all matching companies are returned and that Active companies rank above Strike Off, rather than expecting a specific company number to appear first.

**Manas:** Okay, give me the entire test file again. I don't want partial replacement instructions.

**Gemini:** Sure. Here's the complete updated `tests/search.test.js` file with the corrected test and all the existing test cases.

**Manas:** I've replaced the file and run the tests again.

**Manas:** All 16 tests are passing now. No failures.

**Gemini:** Great! That confirms the updated search behaviour is passing all 16 test cases. We have also verified the handling of spelling mistakes, old names, duplicate names, filters, company numbers and CSV values.

**Manas:** Before finishing, I want to make sure the README properly explains the technical decisions. It should mention why we used plain JavaScript, how the ranking works, how duplicate names are handled and what the limitations are.

**Gemini:** We should document the architecture, search scoring, status-based tie-breaking, testing results and future improvements. We should also explain that server-side search could be considered if the dataset grows significantly.

**Manas:** I also need to deploy this project publicly. GitHub Pages is still showing a yellow status and the website is giving me a 404. I've checked the repository and the files seem to be in the correct locations.

**Gemini:** Let's check the Actions tab to see whether the deployment is queued, running or has failed. If GitHub Pages continues to have issues, we can use another free static hosting provider.

**Manas:** Can we use another free host that is easier to deploy on?

**Gemini:** Yes. Vercel, Netlify and Cloudflare Pages are good alternatives for a static HTML, CSS and JavaScript project.

**Manas:** Let's do it on Vercel. Guide me step by step.

**Gemini:** Sign in to Vercel using GitHub, import the `company-search` repository, keep the root directory unchanged and deploy it as a static project. Once the deployment is ready, test the production URL in an incognito window and on your phone.

**Manas:** One more thing. The assignment asks for AI chat documentation. I want my contribution to be visible too. I don't want it to look like I simply asked AI to build everything. I was involved in the thinking, testing and debugging as well.

**Gemini:** Your actual conversation already demonstrates that involvement. You questioned unexpected ranking behaviour, ran tests, inspected the CSV records, identified the problem with the original test assumption and requested complete code so you could implement and verify the changes. Those are genuine examples of your contribution.

**Manas:** Exactly. I want to make sure I understand the code and can explain why we made these decisions if someone asks me during the evaluation.

**Gemini:** That's the right approach. AI can accelerate development, but you should be able to explain the search algorithm, scoring logic, tie-breaking, testing strategy and trade-offs yourself.

**Manas:** Perfect. I'll finish the deployment, update the README with the live link and prepare the project demonstration.