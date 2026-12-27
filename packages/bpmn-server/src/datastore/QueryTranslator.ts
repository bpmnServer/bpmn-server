/**
 * 
 * 
 input Query:

 ```json
 {		"items.status":"wait",
		"name": "Buy Used Car with Lanes",
		"$or":[
			{"items.candidateGroups":"Owner"},
			{"items.candidateUsers":"User1"}
			]
}
```
	/*

MongoQuery:

 ```json
{	"name":"Buy Used Car with Lanes",
	"$or":[
			{"items":{"$elemMatch":{"candidateGroups":"Owner"}}},
			{"items":{"$elemMatch":{"candidateUsers":"User1"}}}
		],
	"items":{"$elemMatch":{"status":"wait"}
}
```

	And filter items by performing the Query on each Instance Item 

 * 
 * Supported Operators, in a query on items:
 * - $or
 * - $lte, $lt, $gte, $gt, $eq
 * - $exists
 * - $in (the value one of the list's; or a list holding the value)
 *	Not supported: $ne, $nin, $regex, $and (an item matches none of them)
 *
 *	https://www.mongodb.com/docs/manual/reference/operator/query/
 *	
 * */
class QueryTranslator {

	childName;
	constructor(childName) {
		this.childName = childName;
    }
	translateCriteria(query) {

		let match = {};
		let hasMatch = false;
		let newQuery = {};
		Object.keys(query).forEach(key => {
			let val = query[key];
			if (key=='$or')
			{
				let predicates=[];
				let res;
				val.forEach(predicate => {
					res = this.translateCriteria(predicate);
					predicates.push(res);
				});
				newQuery['$or']= predicates;
			}
			else if (key.startsWith(this.childName+'.')) {
				key = key.replace(this.childName + '.', '');
				match[key] = val;
				hasMatch = true;
			}
			else
				newQuery[key] = val;
		});

		if (hasMatch) {
			newQuery[this.childName] = { $elemMatch: match };
		}
		return newQuery;
	}

	private filterOr(item, condition) {
		let pass = false;
		for (let c = 0; c < condition.length; c++) {
			pass = this.filterItem(item, condition[c]);
			if (pass == true)	// or
				break;
		}
		return pass;
    }
	public filterItem(item,query)
	{
//		console.log('--filterItem--', item.seq, JSON.stringify(query),this.childName);
		let pass = true;
		const keys=Object.keys(query);
		for (let k=0; k< Object.keys(query).length;k++)  {
			const key=keys[k];
			let condition = query[key];
			if (key==this.childName)
				pass= this.evaluateCondition(item, condition['$elemMatch']);
			else if (key=='$or')
				pass = this.filterOr(item, condition);

//			console.log('key:', key, 'pass', pass);
			if (!pass)
				break;
		}
		return pass;

	}

	private evaluateCondition(i,condition) {
		let pass = true;
//		console.log('	evaluateCondition',i.seq, condition);
		const keys = Object.keys(condition);
		for (let k = 0; k < keys.length; k++) {
			const key = keys[k];
			let cond = condition[key];
			pass= this.evaluateValue(i,key,cond);
			if (pass===false)
				break;
		}
		return pass;
    }
	
	private evaluateValue(i,key,cond) {
		let pass = true;
			let val = i;
			if (key.includes('.')) {
				let ks = key.split('.');
				// An item without the path's parent has no value at it (not an error).
				ks.forEach(k => {
					val = val == null ? undefined : val[k];
				});
			}
			else 
				val=i[key];
			
			if (typeof cond === 'object' &&
				!Array.isArray(cond) &&
				cond !== null) {
				pass = this.parseComplexCondition(cond, val);
			}
			else if (Array.isArray(val)) {
				if (Array.isArray(cond))
					pass = val.some(r => cond.includes(r))
				else if (!val.includes(cond))
					pass = false;
			}
			else if (cond === null && val == null)
				pass = true;
			else if (val !== cond)
				pass = false;

//			console.log('		cond:', cond, key, i[key], pass);

			if (pass == false)
				return false;
		return pass;
    }

	private parseComplexCondition(condition,val) 
	{
		// every comparison must hold
		return Object.keys(condition).every(cond=>{
			let ret=false;
			let term=condition[cond];
			switch(cond) {
				case '$gte':
					ret=(val>term)||(val===term);
					break;
				case '$gt':
					ret=(val>term);
					break;
				case '$eq':
					ret=(val===term);
					break;
				case '$lte':
					ret=(val<term)||(val===term);
					break;
				case '$lt':
					ret=(val<term);
					break;
				case '$exists':
					 
					// Whether the item has a value there, as asked (the upstream's `$exists: false` never held).
					ret = term ? val !== undefined && val !== null : val === undefined || val === null;
					
					break;
				case '$in':
					if (term.includes(val))
						ret=true;
					else if (Array.isArray(val) && val.includes(term))
						ret=true;
					break;
				default:
					ret=false;
					break;
				}
			return ret;
		});
	}


}

export { QueryTranslator };