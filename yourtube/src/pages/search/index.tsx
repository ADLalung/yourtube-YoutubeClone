import React, { Suspense } from 'react'
import { useRouter } from 'next/router'
import SearchResult from '@/components/SearchResult'

const index = () => {
    const router = useRouter()
    const { q } = router.query
    const searchQuery = Array.isArray(q) ? q[0] || "" : q || ""

  return (
    <div className='flex-1 p-4'>
      <div className='max-w-6xl'>
        {searchQuery && (
            <div className='mb-6'>
                <h1 className='text-xl font-medium mb-4'>Search result for &ldquo;{searchQuery}&rdquo;</h1>
            </div>
        )}
        <Suspense fallback={ <div>Loading search results...</div> }>
            <SearchResult query={searchQuery} />
        </Suspense>
      </div>
    </div>
  )
}

export default index
