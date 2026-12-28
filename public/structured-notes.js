// Central reservation of structured private-note formats. Ordinary Markdown notes
// remain unaffected; a reserved folder or tag cannot bypass its own parser.
import {isResearchNote,parseResearchNote} from './research-model.js'
import {isExecutionNote,parseExecutionNote} from './execution-model.js'
import {isAcademicCareerNote,parseAcademicCareerNote} from './academic-career-model.js'
import {isIntegrationNote,parseIntegrationNote} from './integration-model.js'
const validators=[['research',isResearchNote,parseResearchNote],['execution',isExecutionNote,parseExecutionNote],['academic/career',isAcademicCareerNote,parseAcademicCareerNote],['integration',isIntegrationNote,parseIntegrationNote]]
export function structuredKind(row){return validators.find(([,detect])=>detect(row))?.[0]||null}
export function assertStructuredNote(row,rows){
 const matched=validators.filter(([,detect])=>detect(row))
 if(matched.length>1)throw Error('Conflicting structured note formats.')
 if(matched.length&&!matched[0][2](row,rows))throw Error('Invalid '+matched[0][0]+' note metadata or links. Use its dedicated editor.')
 return row
}
