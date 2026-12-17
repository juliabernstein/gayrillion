// Vercel serverless endpoint: validates answers with OpenAI, then records
// anonymous answer frequency in Supabase so rarity improves as people play.
const ALLOWED = new Set(["music","drag","film","tv","authors","history","internet"]);

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}
function clean(s) {
  return String(s || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "")
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
function rarityFromFrequency(freq, total, aiRarity) {
  // Use crowd frequency once there is a meaningful sample; until then use
  // the model's conservative prior estimate.
  if (total >= 30) {
    const share = freq / total;
    if (share <= 0.01) return {points:100,label:"ONE IN A GAYRILLION"};
    if (share <= 0.03) return {points:85,label:"DEEP CUT"};
    if (share <= 0.08) return {points:60,label:"CULT CLASSIC"};
    if (share <= 0.20) return {points:40,label:"GROUP CHAT LORE"};
    if (share <= 0.40) return {points:25,label:"POP CULTURE 101"};
    return {points:10,label:"PLANKTON"};
  }
  const map = {
    ultra_obscure:{points:100,label:"ONE IN A GAYRILLION"},
    obscure:{points:85,label:"DEEP CUT"},
    niche:{points:60,label:"CULT CLASSIC"},
    known:{points:40,label:"GROUP CHAT LORE"},
    popular:{points:25,label:"POP CULTURE 101"},
    iconic:{points:10,label:"PLANKTON"}
  };
  return map[aiRarity] || map.niche;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return json(res, 405, {error:"POST only"});
  const {questionId, question, category, answer} = req.body || {};
  if (!questionId || !question || !answer || !ALLOWED.has(category) ||
      String(answer).length > 100 || String(question).length > 300) {
    return json(res, 400, {error:"Please provide a valid question and one short answer."});
  }
  if (!process.env.OPENAI_API_KEY) return json(res, 503, {error:"The game owner has not configured the AI key yet."});

  try {
    const aiResp = await fetch("https://api.openai.com/v1/responses", {
      method:"POST",
      headers:{"Authorization":`Bearer ${process.env.OPENAI_API_KEY}`,"Content-Type":"application/json"},
      body:JSON.stringify({
        model:process.env.OPENAI_MODEL || "gpt-4o-mini",
        store:false,
        input:[
          {role:"system",content:"You are the fact-checking judge for GAYRILLION, a queer-culture answer game. Decide whether the submitted answer is a genuinely valid answer to the exact prompt. Accept well-known aliases, stage names, alternate spellings, transliterations, and clear abbreviations. Do not accept vague associations, a category instead of a named answer, or an answer that merely sounds plausible. Be inclusive and culturally broad. Do not infer that a person is queer unless this is publicly established or the prompt can be answered based on their public self-identification. If uncertain, mark invalid. Assign a conservative initial rarity prior based on how likely a general queer-pop-culture-aware audience is to know the answer, not how much you personally like it. Rarity values: iconic, popular, known, niche, obscure, ultra_obscure. Return only the requested structured result."},
          {role:"user",content:`Prompt category: ${category}\nPrompt: ${question}\nPlayer answer: ${answer}\nCheck factual validity and provide canonical name.`}
        ],
        text:{format:{
          type:"json_schema",name:"gayrillion_answer_check",strict:true,
          schema:{
            type:"object",additionalProperties:false,
            properties:{
              valid:{type:"boolean"},
              canonical_answer:{type:"string"},
              confidence:{type:"number"},
              rarity:{type:"string",enum:["iconic","popular","known","niche","obscure","ultra_obscure"]},
              explanation:{type:"string"}
            },
            required:["valid","canonical_answer","confidence","rarity","explanation"]
          }
        }}
      })
    });
    const aiData = await aiResp.json();
    if (!aiResp.ok) {
      console.error("OpenAI error", aiData);
      return json(res, 502, {error:"The answer judge is temporarily unavailable. Try again."});
    }
    const output = (aiData.output || []).flatMap(x=>x.content || []).find(x=>x.type==="output_text")?.text;
    if (!output) return json(res, 502, {error:"The answer judge returned no result. Try again."});
    const judged = JSON.parse(output);
    if (!judged.valid || judged.confidence < 0.72) {
      return json(res, 200, {
        valid:false,points:0,tier:"NOT ACCEPTED",canonicalAnswer:"",
        explanation:judged.explanation || "We couldn't verify that answer confidently."
      });
    }

    let rarity = rarityFromFrequency(0,0,judged.rarity);
    let frequency = null, sampleSize = 0;
    const supa = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (supa && serviceKey) {
      const recordResp = await fetch(`${supa}/rest/v1/rpc/record_gayrillion_answer`, {
        method:"POST",
        headers:{"apikey":serviceKey,"Authorization":`Bearer ${serviceKey}`,"Content-Type":"application/json"},
        body:JSON.stringify({
          p_question_id:questionId,
          p_canonical_answer:clean(judged.canonical_answer || answer),
          p_submitted_answer:String(answer).slice(0,100)
        })
      });
      if (recordResp.ok) {
        const row = await recordResp.json();
        const stats = Array.isArray(row) ? row[0] : row;
        if (stats) {
          frequency = Number(stats.answer_count || 0);
          sampleSize = Number(stats.total_count || 0);
          rarity = rarityFromFrequency(frequency,sampleSize,judged.rarity);
        }
      } else {
        console.error("Supabase recording failed", await recordResp.text());
      }
    }
    return json(res, 200, {
      valid:true,points:rarity.points,tier:rarity.label,
      canonicalAnswer:judged.canonical_answer || answer,
      explanation:judged.explanation,
      frequency,sampleSize,
      scoringBasis:sampleSize >= 30 ? "community frequency" : "AI rarity estimate"
    });
  } catch (err) {
    console.error(err);
    return json(res, 500, {error:"Something went wrong while checking that answer."});
  }
};
